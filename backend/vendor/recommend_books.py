"""ReadLoop: 독후감 기반 도서 후보 검색(Retrieval).

Backend 통합 진입점(recommend_service.py)에서 다음과 같이 호출합니다.

    candidates = retrieve_candidates(
        user_profile=profile,
        read_books=read_books,
        candidate_k=50,
    )

이 파일은 LLM API를 호출하지 않습니다. Top 50 후보 DataFrame을 반환하며,
rerank_recommendations.py에서 Top 20을 재순위화합니다.
"""

import argparse
import json
import numbers
import os
import re
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

try:
    from .validation import validate_top_k
except ImportError:
    from validation import validate_top_k


PROJECT_ROOT = Path(__file__).resolve().parent.parent
EMBEDDING_PATH = PROJECT_ROOT / "data/embeddings/book_embeddings.npy"
METADATA_PATH = PROJECT_ROOT / "data/embeddings/book_metadata.csv"
DESCRIPTION_PATH = PROJECT_ROOT / "data/processed/books_with_description_final.csv"
CANDIDATE_OUTPUT_PATH = PROJECT_ROOT / "data/embeddings/recommendation_candidates.csv"

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-mpnet-base-v2"
NEGATIVE_WEIGHT = 0.20
CATEGORY_BONUS = 0.08
DEFAULT_CANDIDATE_K = 50
MAX_CANDIDATE_K = 200


# 후보로 인정할 최소 코사인 유사도 (positive_similarity 기준).
#
# 기존에는 유사도가 아무리 낮아도 candidate_k개를 무조건 채웠습니다.
# 이제 이 값 미만인 책은 후보에서 제외되므로, 결과가 k개보다 적을 수 있습니다.
#
# 기준값 근거 (현재 1,205권 / paraphrase-multilingual-mpnet-base-v2):
#   - 테스트 프로필의 상위 50개 후보 유사도: 0.37 ~ 0.59
#   - 전체 도서 간 유사도 중앙값: 약 0.40, 하위 25%: 약 0.31
#   → 0.30 미만은 사실상 무관한 책으로 보고 컷.
# 데이터/모델이 바뀌면 재조정 필요. 코드 수정 없이
# READLOOP_MIN_SIMILARITY 환경변수로 바꿀 수 있습니다.
DEFAULT_MIN_SIMILARITY = 0.30


class InsufficientCandidatesError(ValueError):
    """임계값/읽은 책 제외 후 추천 가능한 후보가 하나도 없을 때 발생.

    기존 코드와 호환되도록 ValueError를 상속합니다.
    Backend는 이 예외를 잡아 초기 추천(cold start)으로 대체할 수 있습니다.
    """


def resolve_min_similarity(min_similarity=None):
    """함수 인자 > 환경변수 > 기본값 순으로 임계값을 결정하고 검증합니다."""
    if min_similarity is None:
        env_value = os.getenv("READLOOP_MIN_SIMILARITY", "").strip()
        if env_value:
            try:
                min_similarity = float(env_value)
            except ValueError as exc:
                raise ValueError(
                    f"READLOOP_MIN_SIMILARITY는 숫자여야 합니다: {env_value!r}"
                ) from exc
        else:
            min_similarity = DEFAULT_MIN_SIMILARITY

    if isinstance(min_similarity, bool) or not isinstance(min_similarity, numbers.Real):
        raise ValueError("min_similarity는 숫자여야 합니다.")
    min_similarity = float(min_similarity)
    if not np.isfinite(min_similarity) or not -1.0 <= min_similarity <= 1.0:
        raise ValueError("min_similarity는 -1.0 이상 1.0 이하여야 합니다.")
    return min_similarity


def clean_string(value):
    """NaN/None을 빈 문자열로 정리합니다."""
    if value is None:
        return ""
    if isinstance(value, (list, dict)):
        return ""
    try:
        if pd.isna(value):
            return ""
    except (TypeError, ValueError):
        pass
    return str(value).strip()


def normalize_title(title):
    """제목에 붙은 부제/영문 병기 등을 제외해 중복 추천을 줄입니다."""
    text = clean_string(title).casefold()
    for separator in ("=", ":", "/"):
        text = text.split(separator, 1)[0]
    return re.sub(r"\s+", " ", text).strip()


def profile_strings(user_profile, key):
    """분석 담당자와 합의한 list[str] 프로필 필드를 검사합니다."""
    values = user_profile.get(key, [])
    if values is None:
        return []
    if not isinstance(values, list) or any(not isinstance(x, str) for x in values):
        raise ValueError(f"user_profile['{key}']는 문자열 목록이어야 합니다.")
    return [x.strip() for x in values if x.strip()]


def extract_read_books(read_books):
    """읽은 책은 제목 문자열 또는 {'isbn13': ..., 'title': ...} 형태를 지원합니다."""
    isbn_set, title_set = set(), set()
    for item in read_books or []:
        if isinstance(item, str):
            title = item
            isbn = ""
        elif isinstance(item, dict):
            isbn = clean_string(item.get("isbn13"))
            title = clean_string(item.get("title"))
        else:
            raise ValueError("read_books 항목은 제목 문자열 또는 책 정보 딕셔너리여야 합니다.")
        if isbn:
            isbn_set.add(isbn)
        if normalize_title(title):
            title_set.add(normalize_title(title))
    return isbn_set, title_set


@lru_cache(maxsize=1)
def load_catalog():
    """도서 임베딩과 메타데이터를 한 번만 로드합니다.

    book_metadata.csv의 행 순서를 유지해야 각 embedding_index가 정확히 대응합니다.
    데이터 파일을 갱신했다면 서버 재시작 또는 load_catalog.cache_clear()가 필요합니다.
    """
    for path in (EMBEDDING_PATH, METADATA_PATH, DESCRIPTION_PATH):
        if not path.is_file():
            raise FileNotFoundError(f"필수 도서 파일이 없습니다: {path}")

    book_embeddings = np.load(EMBEDDING_PATH).astype(np.float32, copy=False)
    metadata = pd.read_csv(METADATA_PATH, dtype={"isbn13": str})
    descriptions = pd.read_csv(
        DESCRIPTION_PATH, dtype={"isbn13": str},
        usecols=["isbn13", "description"]
    )

    if book_embeddings.ndim != 2 or len(book_embeddings) != len(metadata):
        raise ValueError("임베딩과 메타데이터의 행 수 또는 임베딩 형태가 맞지 않습니다.")
    for column in ("isbn13", "title", "category"):
        if column not in metadata.columns:
            raise ValueError(f"book_metadata.csv에 필수 컬럼이 없습니다: {column}")

    # merge로 행 수/순서가 바뀌지 않게 ISBN별 description을 매핑합니다.
    descriptions["isbn13"] = descriptions["isbn13"].fillna("").astype(str).str.strip()
    descriptions = descriptions.drop_duplicates("isbn13", keep="first")
    description_map = descriptions.set_index("isbn13")["description"]
    metadata["isbn13"] = metadata["isbn13"].fillna("").astype(str).str.strip()
    mapped_description = metadata["isbn13"].map(description_map).fillna("")
    if "description" in metadata.columns:
        original = metadata["description"].fillna("").astype(str)
        metadata["description"] = original.where(original.str.strip().ne(""), mapped_description)
    else:
        metadata["description"] = mapped_description

    metadata["normalized_title"] = metadata["title"].map(normalize_title)

    # 코사인 유사도가 되도록 도서 벡터도 정규화합니다.
    norms = np.linalg.norm(book_embeddings, axis=1, keepdims=True)
    if np.any(norms == 0):
        raise ValueError("0벡터인 도서 임베딩이 포함되어 있습니다.")
    book_embeddings = book_embeddings / norms
    return book_embeddings, metadata


@lru_cache(maxsize=1)
def load_model():
    from huggingface_hub import try_to_load_from_cache
    from sentence_transformers import SentenceTransformer

    cache = PROJECT_ROOT / '.model-cache'
    previous_cache = PROJECT_ROOT.parent.parent / 'readloop' / 'backend' / '.model-cache'
    for directory in dict.fromkeys((cache, previous_cache)):
        weights = try_to_load_from_cache(MODEL_NAME, 'model.safetensors', cache_dir=directory)
        if not isinstance(weights, str):
            continue
        snapshot = Path(weights).parent
        if all((snapshot / name).is_file() for name in (
            'config.json', 'modules.json', 'tokenizer.json', '1_Pooling/config.json'
        )):
            return SentenceTransformer(str(snapshot), local_files_only=True,
                                       device='cpu', trust_remote_code=False)
    return SentenceTransformer(MODEL_NAME, cache_folder=str(cache),
                               device='cpu', trust_remote_code=False)


def matches_category(category, preferred_categories):
    """KDC 전체 경로와 개별 장르명(예: '소설') 모두 처리합니다."""
    full = clean_string(category).casefold()
    segments = [part.strip() for part in full.split(">")]
    for preferred in preferred_categories:
        pref = preferred.casefold().strip()
        if not pref:
            continue
        if pref == full or pref in segments:
            return True
        # 한글자 단어 오매칭을 줄이기 위해 전체 경로 부분 일치는 2글자 이상일 때만.
        if len(pref) >= 2 and (pref in full or full in pref):
            return True
    return False


def retrieve_candidates(
    user_profile,
    read_books=None,
    candidate_k=DEFAULT_CANDIDATE_K,
    save_csv=False,
    min_similarity=None,
):
    """사용자 취향 기반 후보 도서 Top-N을 반환합니다.

    Args:
        user_profile: 분석 담당자와 합의한 필드의 dict.
          preferred_topics, preferred_elements, disliked_elements,
          preferred_categories, (선택) read_books
        read_books: Backend에서 전달하는 읽은 책 목록. None이면 프로필의 값을 사용.
        candidate_k: 최대 후보 수 (보통 50). 1 이상 MAX_CANDIDATE_K 이하 정수.
        save_csv: 로컬 디버깅 목적으로만 CSV 저장.
        min_similarity: 최소 코사인 유사도(positive_similarity).
          None이면 READLOOP_MIN_SIMILARITY 환경변수, 없으면 DEFAULT_MIN_SIMILARITY.

    Returns:
        pd.DataFrame: 1차 점수순 도서 후보 (description 포함).
          임계값을 넘는 책이 부족하면 candidate_k개보다 적을 수 있습니다.

    Raises:
        InsufficientCandidatesError: 임계값을 넘는 후보가 하나도 없을 때.
    """
    if not isinstance(user_profile, dict):
        raise ValueError("user_profile은 딕셔너리여야 합니다.")
    candidate_k = validate_top_k(
        candidate_k, name="candidate_k", max_value=MAX_CANDIDATE_K
    )
    min_similarity = resolve_min_similarity(min_similarity)

    topics = profile_strings(user_profile, "preferred_topics")
    preferred_elements = profile_strings(user_profile, "preferred_elements")
    disliked_elements = profile_strings(user_profile, "disliked_elements")
    preferred_categories = profile_strings(user_profile, "preferred_categories")

    # 카테고리 정보만 있는 프로필도 최소한의 추천은 가능하게 합니다.
    positive_parts = []
    if topics:
        positive_parts.append("선호하는 주제: " + ", ".join(topics))
    if preferred_elements:
        positive_parts.append("선호하는 작품 요소: " + ", ".join(preferred_elements))
    if not positive_parts and preferred_categories:
        positive_parts.append("선호하는 분야: " + ", ".join(preferred_categories))
    if not positive_parts:
        raise ValueError("개인화 추천에는 선호 주제/요소/분야 중 하나 이상이 필요합니다.")

    positive_text = ". ".join(positive_parts)
    negative_text = "작품의 특징: " + ", ".join(disliked_elements) if disliked_elements else ""
    if read_books is None:
        read_books = user_profile.get("read_books", [])
    read_isbns, read_titles = extract_read_books(read_books)

    book_embeddings, metadata = load_catalog()
    model = load_model()
    positive_embedding = model.encode(
        positive_text, convert_to_numpy=True, normalize_embeddings=True
    )
    positive_embedding = np.asarray(positive_embedding, dtype=np.float32).reshape(-1)
    if book_embeddings.shape[1] != len(positive_embedding):
        raise ValueError("사용자 임베딩과 도서 임베딩의 차원이 다릅니다. 모델을 확인하세요.")
    positive_similarities = book_embeddings @ positive_embedding

    # 읽은 책의 임베딩을 취향 신호로 함께 사용
    read_mask = metadata["normalized_title"].isin(read_titles).to_numpy()
    if read_mask.any():
        read_vec = book_embeddings[read_mask].mean(axis=0)
        read_vec = read_vec / np.linalg.norm(read_vec)
        read_similarities = book_embeddings @ read_vec
        positive_similarities = 0.5 * positive_similarities + 0.5 * read_similarities

    if negative_text:
        negative_embedding = model.encode(
            negative_text, convert_to_numpy=True, normalize_embeddings=True
        )
        negative_embedding = np.asarray(negative_embedding, dtype=np.float32).reshape(-1)
        negative_similarities = book_embeddings @ negative_embedding
    else:
        negative_similarities = np.zeros(len(metadata), dtype=np.float32)

    category_bonuses = np.array(
        [CATEGORY_BONUS if matches_category(cat, preferred_categories) else 0.0
         for cat in metadata["category"]],
        dtype=np.float32,
    )
    retrieval_scores = (
        positive_similarities
        - NEGATIVE_WEIGHT * negative_similarities
        + category_bonuses
    )

    # 점수가 높은 순으로 읽은 책과 제목 중복을 제외합니다.
    candidates, seen_titles, seen_isbns = [], set(), set()
    below_threshold_count = 0
    for index in np.argsort(-retrieval_scores, kind="stable"):
        # 유사도가 임계값 미만인 책은 카테고리 보너스로 순위가 올라왔더라도 제외
        if positive_similarities[index] < min_similarity:
            below_threshold_count += 1
            continue
        row = metadata.iloc[int(index)]
        title = clean_string(row.get("title"))
        normalized_title = normalize_title(title)
        isbn = clean_string(row.get("isbn13"))
        if not normalized_title:
            continue
        if isbn in read_isbns or normalized_title in read_titles:
            continue
        if normalized_title in seen_titles or (isbn and isbn in seen_isbns):
            continue
        seen_titles.add(normalized_title)
        if isbn:
            seen_isbns.add(isbn)

        candidates.append({
            "candidate_rank": len(candidates) + 1,
            "embedding_index": int(index),
            "isbn13": isbn,
            "title": title,
            "author": clean_string(row.get("author")),
            "category": clean_string(row.get("category")),
            "description": clean_string(row.get("description")),
            "positive_similarity": float(positive_similarities[index]),
            "negative_similarity": float(negative_similarities[index]),
            "negative_penalty": float(NEGATIVE_WEIGHT * negative_similarities[index]),
            "category_bonus": float(category_bonuses[index]),
            "retrieval_score": float(retrieval_scores[index]),
        })
        if len(candidates) >= candidate_k:
            break

    if not candidates:
        raise InsufficientCandidatesError(
            "추천할 도서 후보가 없습니다. "
            f"(최소 유사도 {min_similarity:.2f} 미만 {below_threshold_count}권 제외, "
            "읽은 책/중복 제목 제외 후)"
        )
    result = pd.DataFrame(candidates)
    if save_csv:
        CANDIDATE_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        result.to_csv(CANDIDATE_OUTPUT_PATH, index=False, encoding="utf-8-sig")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="ReadLoop 독후감 기반 추천 후보 검색")
    parser.add_argument("--profile-json", required=True, help="사용자 취향 프로필 JSON 파일")
    parser.add_argument("--candidate-k", type=int, default=DEFAULT_CANDIDATE_K)
    parser.add_argument("--save-csv", action="store_true", help="실험용 후보 CSV 저장")
    parser.add_argument("--min-similarity", type=float, default=None,
                        help=f"최소 코사인 유사도 (기본 {DEFAULT_MIN_SIMILARITY})")
    args = parser.parse_args()
    with open(args.profile_json, encoding="utf-8") as f:
        profile = json.load(f)
    results = retrieve_candidates(
        profile, candidate_k=args.candidate_k, save_csv=args.save_csv,
        min_similarity=args.min_similarity,
    )
    print(results[["candidate_rank", "title", "retrieval_score"]].to_string(index=False))
    if args.save_csv:
        print(f"후보 저장: {CANDIDATE_OUTPUT_PATH}")
