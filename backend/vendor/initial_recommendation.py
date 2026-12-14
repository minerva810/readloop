import os
import re
import threading
from pathlib import Path

import pandas as pd

try:
    from .validation import MAX_TOP_K, validate_top_k
except ImportError:
    from validation import MAX_TOP_K, validate_top_k


# ============================================================
# 1. 기본 설정
# ============================================================

# 실행 위치(cwd)와 무관하게 동작하도록 프로젝트 루트 기준 절대 경로 사용
PROJECT_ROOT = Path(__file__).resolve().parent.parent

DATA_PATH = (
    PROJECT_ROOT
    / "data/processed/books_with_description_final.csv"
)

# 최종 초기 추천 도서 수
TOP_K = 9
SUPPORTED_AGE_GROUPS = ("20대", "30대", "40대", "50대")


# ============================================================
# 2. 사용자에게 보여줄 선호 장르
# ============================================================

USER_GENRES = [
    "소설",
    "에세이·수필",
    "시·희곡",
    "경제·경영",
    "인문·철학",
    "심리",
    "사회·정치",
    "역사·문화",
    "과학",
    "건강·의학",
    "육아·생활",
    "예술·취미",
]


# ============================================================
# 3. 도서관 category → ReadLoop 사용자용 장르 변환
# ============================================================

def map_category_to_user_genre(category):
    """
    도서관 정보나루/KDC 기반 category를
    ReadLoop 사용자용 장르로 변환한다.

    예:
    문학 > 한국문학 > 소설
        -> 소설

    사회과학 > 경제학 > 금융
        -> 경제·경영
    """

    category = str(category).strip()

    if not category:
        return "기타"

    parts = [
        part.strip()
        for part in category.split(">")
    ]

    # --------------------------------------------------------
    # 소설
    # --------------------------------------------------------

    if "문학" in category and "소설" in category:
        return "소설"

    # --------------------------------------------------------
    # 에세이 / 수필 / 르포 / 일기 / 기행
    # --------------------------------------------------------

    essay_keywords = [
        "수필",
        "르포르타주",
        "일기",
        "서간",
        "기행",
        "강연집",
        "수필집",
        "연설문집",
        "잡저",
    ]

    if "문학" in category:
        if any(
            keyword in category
            for keyword in essay_keywords
        ):
            return "에세이·수필"

    # --------------------------------------------------------
    # 시 / 희곡
    # --------------------------------------------------------

    if "문학" in category:
        if "시" in parts or "희곡" in category:
            return "시·희곡"

    # --------------------------------------------------------
    # 경제 / 경영
    # --------------------------------------------------------

    economy_keywords = [
        "경제학",
        "금융",
        "경영관리",
        "경제각론",
        "경제정책",
        "보험",
    ]

    if any(
        keyword in category
        for keyword in economy_keywords
    ):
        return "경제·경영"

    # --------------------------------------------------------
    # 심리
    # --------------------------------------------------------

    if "심리학" in category:
        return "심리"

    # --------------------------------------------------------
    # 인문 / 철학
    # --------------------------------------------------------

    philosophy_keywords = [
        "철학",
        "윤리학",
        "도덕철학",
        "인식론",
        "인간학",
        "경학",
    ]

    if any(
        keyword in category
        for keyword in philosophy_keywords
    ):
        return "인문·철학"

    # --------------------------------------------------------
    # 사회 / 정치
    # --------------------------------------------------------

    social_keywords = [
        "사회학",
        "사회문제",
        "사회조직",
        "정치학",
        "정치, 경제, 사회, 문화사정",
        "여성문제",
    ]

    if any(
        keyword in category
        for keyword in social_keywords
    ):
        return "사회·정치"

    # --------------------------------------------------------
    # 역사 / 문화
    # --------------------------------------------------------

    history_keywords = [
        "역사",
        "세계사",
        "한국",
        "중국",
        "지리",
        "민속학",
        "민간전승",
        "민족학",
        "신화",
    ]

    if any(
        keyword in category
        for keyword in history_keywords
    ):
        return "역사·문화"

    # --------------------------------------------------------
    # 건강 / 의학
    # --------------------------------------------------------

    medical_keywords = [
        "의학",
        "내과",
        "외과",
        "위생학",
        "공공의학",
    ]

    if any(
        keyword in category
        for keyword in medical_keywords
    ):
        return "건강·의학"

    # --------------------------------------------------------
    # 육아 / 생활
    # --------------------------------------------------------

    life_keywords = [
        "육아",
        "가정학",
        "가정생활",
        "가정관리",
        "식품",
        "식료",
    ]

    if any(
        keyword in category
        for keyword in life_keywords
    ):
        return "육아·생활"

    # --------------------------------------------------------
    # 과학
    # --------------------------------------------------------

    science_keywords = [
        "자연과학",
        "생물과학",
        "생물학",
        "동물학",
        "물리학",
        "천문학",
        "지학",
        "고생물학",
        "생물진화",
        "공학",
        "공업",
    ]

    if any(
        keyword in category
        for keyword in science_keywords
    ):
        return "과학"

    # --------------------------------------------------------
    # 예술 / 취미
    # --------------------------------------------------------

    art_keywords = [
        "예술",
        "미술",
        "회화",
        "오락",
        "운동",
    ]

    if any(
        keyword in category
        for keyword in art_keywords
    ):
        return "예술·취미"

    # --------------------------------------------------------
    # 위 조건에 포함되지 않은 문학
    # --------------------------------------------------------

    if "문학" in category:
        return "에세이·수필"

    # --------------------------------------------------------
    # 분류하기 어려운 항목
    # --------------------------------------------------------

    return "기타"


# ============================================================
# 4. 데이터 불러오기 (프로세스 내 캐시)
#
# 기존: 추천 함수 호출마다 CSV 전체를 읽고 장르 매핑을 다시 계산
# 변경: 최초 1회만 읽어서 전처리 결과를 메모리에 보관
#
# - CSV 파일의 수정 시각/크기가 바뀌면 다음 호출 때 자동으로 다시 읽음
#   (데이터 갱신 시 서버 재시작 불필요)
# - 호출자에게는 복사본을 반환하므로, 추천 함수가 컬럼을 추가해도
#   캐시 원본은 오염되지 않음
# - 멀티스레드 서버(Flask 등)에서도 동시에 한 번만 로드되도록 Lock 사용
# - 추후 DB 조회로 바꿀 때는 _read_books_source()만 교체하면 됨
# ============================================================

_BOOKS_CACHE = {
    "signature": None,
    "df": None,
}

_BOOKS_CACHE_LOCK = threading.Lock()


def _data_signature():
    """캐시 유효성 판단용 (파일 경로, 수정 시각, 크기)."""

    if not os.path.exists(DATA_PATH):
        raise FileNotFoundError(
            f"도서 데이터셋을 찾을 수 없습니다: {DATA_PATH}"
        )

    stat = os.stat(DATA_PATH)

    return (
        str(DATA_PATH),
        stat.st_mtime_ns,
        stat.st_size,
    )


def load_books(use_cache=True):
    """
    전처리된 도서 DataFrame을 반환한다.

    use_cache=False면 캐시를 무시하고 원본을 새로 읽는다.
    반환값은 항상 복사본이므로 자유롭게 수정해도 된다.
    """

    signature = _data_signature()

    if not use_cache:
        return _read_books_source()

    with _BOOKS_CACHE_LOCK:

        if (
            _BOOKS_CACHE["df"] is None
            or _BOOKS_CACHE["signature"] != signature
        ):
            _BOOKS_CACHE["df"] = _read_books_source()
            _BOOKS_CACHE["signature"] = signature

        cached_df = _BOOKS_CACHE["df"]

    return cached_df.copy()


def clear_books_cache():
    """테스트 또는 강제 재로딩이 필요할 때 캐시를 비운다."""

    with _BOOKS_CACHE_LOCK:
        _BOOKS_CACHE["df"] = None
        _BOOKS_CACHE["signature"] = None


def _read_books_source():
    """CSV를 읽고 추천에 필요한 전처리를 수행한다. (캐시 대상)"""

    df = pd.read_csv(
        DATA_PATH,
        dtype={"isbn13": str},
    )

    required_columns = [
        "isbn13",
        "title",
        "category",
        "age_groups",
        "age_group_count",
    ]

    missing_columns = [
        column
        for column in required_columns
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"필수 컬럼이 없습니다: {missing_columns}"
        )

    # 문자열 컬럼 결측치 처리
    df["title"] = (
        df["title"]
        .fillna("")
        .astype(str)
    )

    df["category"] = (
        df["category"]
        .fillna("")
        .astype(str)
    )

    df["age_groups"] = (
        df["age_groups"]
        .fillna("")
        .astype(str)
    )

    # 숫자형 처리
    df["age_group_count"] = pd.to_numeric(
        df["age_group_count"],
        errors="coerce",
    ).fillna(0)

    if "adult_loan_count" in df.columns:
        df["adult_loan_count"] = pd.to_numeric(
            df["adult_loan_count"],
            errors="coerce",
        ).fillna(0)

    if "best_ranking" in df.columns:
        df["best_ranking"] = pd.to_numeric(
            df["best_ranking"],
            errors="coerce",
        )

    # 기존 96개 category를
    # ReadLoop 사용자용 장르로 변환
    df["user_genre"] = (
        df["category"]
        .apply(map_category_to_user_genre)
    )

    # 사용자 입력과 무관한 전처리는 캐시 단계에서 한 번만 계산
    df["isbn13"] = (
        df["isbn13"]
        .fillna("")
        .astype(str)
        .str.strip()
    )

    df["normalized_title"] = (
        df["title"]
        .apply(normalize_title)
    )

    return df


# ============================================================
# 5. 연령대 일치 여부
# ============================================================

def check_age_match(
    book_age_groups,
    user_age_group,
):
    """
    예:

    사용자 연령대:
    20대

    책 age_groups:
    20대,30대,40대

    -> True
    """

    groups = [
        group.strip()
        for group in str(
            book_age_groups
        ).split(",")
        if group.strip()
    ]

    return user_age_group in groups


# ============================================================
# 6. 제목 정규화
# ============================================================

def normalize_title(title):
    """
    동일 책이 제목 표기 차이로 중복 추천되는 것을 줄인다.

    예:
    불편한 편의점 :김호연 장편소설
    -> 불편한 편의점
    """

    title = str(title).lower().strip()

    # ':' 뒤 부가 정보 제거
    title = title.split(":")[0].strip()

    # 여러 공백을 하나로
    title = re.sub(
        r"\s+",
        " ",
        title,
    )

    return title


# ============================================================
# 7. 도서 정렬 함수
# ============================================================

def sort_books(df):
    """
    신규 사용자의 연령대 인기 여부를 가장 먼저 보고,
    그 다음 대출 횟수와 인기 순위를 사용한다.
    """

    sort_columns = []
    ascending = []

    # 해당 연령대에서 인기 있었던 책 우선
    if "age_match" in df.columns:
        sort_columns.append("age_match")
        ascending.append(False)

    # 대출 횟수가 많은 책 우선
    if "adult_loan_count" in df.columns:
        sort_columns.append(
            "adult_loan_count"
        )
        ascending.append(False)

    # best_ranking은 숫자가 작을수록 높은 순위
    if "best_ranking" in df.columns:
        sort_columns.append(
            "best_ranking"
        )
        ascending.append(True)

    if not sort_columns:
        return df

    return df.sort_values(
        by=sort_columns,
        ascending=ascending,
        na_position="last",
    )


# ============================================================
# 8. 신규 사용자 초기 추천
# ============================================================

def recommend_initial_books(
    age_group,
    preferred_genres,
    top_k=TOP_K,
    *,
    read_books=None,
):
    """
    신규 사용자에게 연령대 + 선호 장르를 이용하여
    초기 도서를 추천한다.

    기본 원칙

    1. 사용자가 선택한 장르의 책을 추천한다.
    2. 선택한 장르가 여러 개면 장르별로 균형 있게 배분한다.
    3. 각 장르 안에서는 사용자 연령대 인기 도서를 우선한다.
    4. 대출 횟수와 인기 순위를 추가 정렬 기준으로 사용한다.
    5. 한 장르의 책이 배분량보다 적으면
       다른 선택 장르에서 부족분을 채운다.
    6. 선택하지 않은 장르의 책으로는 채우지 않는다.
       선택 장르의 책이 top_k보다 적으면 있는 만큼만 반환한다.
       (예: 시·희곡만 선택, 해당 도서 7권 → 7권 반환)
    7. 최종적으로 최대 top_k권(기본 9권)을 추천한다.

    top_k는 1 이상 MAX_TOP_K(20) 이하의 정수만 허용한다.
    """

    # --------------------------------------------------------
    # 8-1. 사용자 입력 검증
    #
    # 잘못된 입력이면 데이터를 읽기 전에 바로 실패
    # --------------------------------------------------------

    top_k = validate_top_k(
        top_k,
        name="top_k",
        max_value=MAX_TOP_K,
    )

    # None is an unselected/unsupported age in the app. It confers no age match.
    if age_group is not None and age_group not in SUPPORTED_AGE_GROUPS:
        raise ValueError(
            "age_group은 "
            "20대, 30대, 40대, 50대 중 하나여야 합니다."
        )

    if not preferred_genres:
        raise ValueError(
            "선호 장르를 최소 1개 선택해야 합니다."
        )

    # 중복 선택 제거
    preferred_genres = list(
        dict.fromkeys(preferred_genres)
    )

    invalid_genres = [
        genre
        for genre in preferred_genres
        if genre not in USER_GENRES
    ]

    if invalid_genres:
        raise ValueError(
            f"지원하지 않는 장르입니다: {invalid_genres}"
        )

    # 캐시된 전처리 데이터의 복사본 (CSV 재로딩 없음)
    df = load_books()
    excluded = read_books or []
    excluded_isbns = {str(book.get("isbn13", "")).strip() for book in excluded}
    excluded_titles = {normalize_title(book.get("title", "")) for book in excluded}
    df = df.loc[~df["isbn13"].isin(excluded_isbns)
                & ~df["normalized_title"].isin(excluded_titles)].copy()

    # --------------------------------------------------------
    # 8-2. 각 책의 사용자 연령대 일치 여부
    # --------------------------------------------------------

    df["age_match"] = (
        df["age_groups"]
        .apply(
            lambda x: check_age_match(
                x,
                age_group,
            )
        )
    )

    # --------------------------------------------------------
    # 8-3. 제목 정규화
    #
    # normalized_title은 load_books() 캐시 단계에서 계산됨
    # --------------------------------------------------------

    # --------------------------------------------------------
    # 8-4. 선택 장르에 해당하는 책만 1차 후보로 사용
    # --------------------------------------------------------

    candidates = df[
        df["user_genre"].isin(
            preferred_genres
        )
    ].copy()

    # --------------------------------------------------------
    # 8-5. 선택 장르별 추천 권수 계산
    #
    # 예:
    # 1개 장르 → 9권
    # 2개 장르 → 5권 + 4권
    # 3개 장르 → 3권 + 3권 + 3권
    # 4개 장르 → 3 + 2 + 2 + 2
    # 9개 장르 → 각 1권
    # --------------------------------------------------------

    genre_count = len(preferred_genres)

    base_count = top_k // genre_count
    remainder = top_k % genre_count

    selected_books = []

    # --------------------------------------------------------
    # 8-6. 장르별 추천
    # --------------------------------------------------------

    for index, genre in enumerate(
        preferred_genres
    ):

        genre_books = candidates[
            candidates["user_genre"]
            == genre
        ].copy()

        # 연령대 → 대출량 → 인기순위 기준 정렬
        genre_books = sort_books(
            genre_books
        )

        # 동일 제목 제거
        genre_books = (
            genre_books
            .drop_duplicates(
                subset=["normalized_title"],
                keep="first",
            )
        )

        # 장르별 기본 추천 권수
        take_count = base_count

        # 나머지가 있으면 앞 장르부터 1권씩 추가
        if index < remainder:
            take_count += 1

        selected = genre_books.head(
            take_count
        ).copy()

        # 추천 출처 표시
        selected["recommendation_type"] = (
            "선호 장르 추천"
        )

        selected_books.append(
            selected
        )

    # --------------------------------------------------------
    # 8-7. 장르별 결과 합치기
    # --------------------------------------------------------

    if selected_books:

        result = pd.concat(
            selected_books,
            ignore_index=True,
        )

    else:

        result = pd.DataFrame(
            columns=df.columns
        )

    # --------------------------------------------------------
    # 8-8. 전체 결과에서 ISBN / 제목 중복 제거
    # --------------------------------------------------------

    if not result.empty:

        result = result.drop_duplicates(
            subset=["isbn13"],
            keep="first",
        )

        result = result.drop_duplicates(
            subset=["normalized_title"],
            keep="first",
        )

    # ========================================================
    # 9. 장르 배분량을 못 채운 경우, 선택 장르 안에서만 재배분
    #
    # 예: 시·희곡 + 소설, top_k=20 → 10권 + 10권 배분
    #     시·희곡이 7권뿐이면 남은 3권을 소설에서 추가로 채움
    #
    # 선택하지 않은 장르의 책으로는 보충하지 않는다.
    # 선택 장르의 책이 전부 합쳐 top_k보다 적으면
    # 있는 만큼만 반환한다. (예: 시·희곡만 선택 → 7권)
    # ========================================================

    if len(result) < top_k:

        already_selected_isbn = set(
            result["isbn13"]
            .astype(str)
        )

        already_selected_titles = set(
            result["normalized_title"]
        )

        remaining = candidates[
            ~candidates["isbn13"]
            .astype(str)
            .isin(already_selected_isbn)
            &
            ~candidates["normalized_title"]
            .isin(already_selected_titles)
        ]

        remaining = sort_books(
            remaining
        )

        remaining = (
            remaining
            .drop_duplicates(
                subset=["isbn13"],
                keep="first",
            )
            .drop_duplicates(
                subset=["normalized_title"],
                keep="first",
            )
        )

        additional_books = (
            remaining
            .head(top_k - len(result))
            .copy()
        )

        additional_books[
            "recommendation_type"
        ] = "선호 장르 추천"

        result = pd.concat(
            [
                result,
                additional_books,
            ],
            ignore_index=True,
        )

    # ========================================================
    # 10. 최종적으로 최대 top_k권
    #     (선택 장르의 책이 부족하면 top_k보다 적을 수 있음)
    # ========================================================

    result = result.head(
        top_k
    ).copy()

    # 추천 순위 생성
    result.insert(
        0,
        "recommendation_rank",
        range(
            1,
            len(result) + 1
        ),
    )

    # ========================================================
    # 12. 최종 출력 컬럼
    # ========================================================

    output_columns = [
        "recommendation_rank",
        "isbn13",
        "title",
        "author",
        "category",
        "user_genre",
        "age_groups",
        "adult_loan_count",
        "best_ranking",
        "recommendation_type",
    ]

    output_columns = [
        column
        for column in output_columns
        if column in result.columns
    ]

    return result[
        output_columns
    ]


# ============================================================
# 13. 카테고리 매핑 현황 확인
# ============================================================

def print_genre_mapping_summary():

    df = load_books()

    print("\n" + "=" * 70)
    print("ReadLoop 사용자용 장르 매핑 결과")
    print("=" * 70)

    print(
        df["user_genre"]
        .value_counts()
        .to_string()
    )

    # 기타로 남은 기존 category 확인
    other_categories = (
        df[
            df["user_genre"]
            == "기타"
        ]["category"]
        .value_counts(
            dropna=False
        )
    )

    if len(other_categories) > 0:

        print(
            "\n[기타로 분류된 기존 category]"
        )

        print(
            other_categories
            .to_string()
        )


# ============================================================
# 14. 실행 테스트
# ============================================================

if __name__ == "__main__":

    # --------------------------------------------------------
    # 신규 사용자 테스트 프로필
    # --------------------------------------------------------

    user_profile = {
        "age_group": "20대",

        "preferred_genres": [
            "소설",
            "심리",
            "경제·경영",
        ],
    }

    # --------------------------------------------------------
    # 장르 매핑 현황 출력
    # --------------------------------------------------------

    print_genre_mapping_summary()

    # --------------------------------------------------------
    # 초기 추천 실행
    # --------------------------------------------------------

    recommendations = (
        recommend_initial_books(
            age_group=user_profile[
                "age_group"
            ],
            preferred_genres=user_profile[
                "preferred_genres"
            ],
            top_k=TOP_K,
        )
    )

    # --------------------------------------------------------
    # 결과 출력
    # --------------------------------------------------------

    print("\n" + "=" * 70)
    print("ReadLoop 신규 사용자 초기 추천")
    print("=" * 70)

    print(
        f"연령대: "
        f"{user_profile['age_group']}"
    )

    print(
        "선호 장르: "
        + ", ".join(
            user_profile[
                "preferred_genres"
            ]
        )
    )

    print(
        f"추천 도서 수: "
        f"{len(recommendations)}권"
    )

    print("\n추천 결과")

    print(
        recommendations
        .to_string(
            index=False
        )
    )