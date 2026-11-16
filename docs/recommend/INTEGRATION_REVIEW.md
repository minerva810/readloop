# 추천 코드 확인 및 Q&A 이식 검토

현재 `ai/recommend/`는 제거되었습니다. 이 문서는 팀원 코드의 최초 검토 이력을 보존합니다.
Q&A에 필요했던 카테고리 변환 함수만 역할에 맞게
[ai/qa/genre_mapping.py](../../ai/qa/genre_mapping.py)로 분리했으며, 추천·검색·재순위화 기능은 현재 저장소에서 제공하지 않습니다.

확인일: 2026-11-16. 추천 담당 팀원이 제공한 코드를 기준으로 정리합니다.
아래 내용은 현재 구현과 이식 검토이며, 분석 API에 추천·Q&A가 연결된 상태는 아닙니다.
이 문서의 아래 상세 검토는 최초 확인 당시 동작입니다. 이후 Q&A 코드는 `ai/qa/`로 분리되었고,
질문 목록 분리·유형 라벨·소진 시 재사용 fallback이 적용되었습니다.
현재 질문 생성 계약은 [Q&A 문서](../qa/README.md)를 우선 참고하세요.
현재는 Q&A 입출력 Pydantic 스키마와 `input_type="qna"` 분석 입력도 연결되어 있습니다.
아래의 미연결·변환 관련 설명은 초기 검토 기록이며 현재 계약은
[Backend mapping](../Backend_mapping.md)을 참고하세요. 질문 생성의 REST 라우트와 추천 연결은 여전히 별도 작업입니다.

## 파일과 추천 흐름

| 파일 | 역할 | 주요 입출력 |
| --- | --- | --- |
| `initial_recommendation.py` (제거됨) | 초기 프로필 기반 추천 | `age_group`, `preferred_genres`, `top_k` → 도서 DataFrame |
| `recommend_books.py` (제거됨) | 누적 취향의 임베딩 검색 | 구조화 취향, 읽은 책 → 후보 DataFrame |
| `rerank_recommendations.py` (제거됨) | 후보 재순위화·추천 이유 | 취향, 후보 → 최종 추천 DataFrame |
| [qa_question_generator.py](../../ai/qa/qa_question_generator.py) | 규칙·LLM 질문 생성, 답변 텍스트 변환 | 도서, 취향, 과거 질문, 답변 유형 → 질문 3개 |
| `validation.py` (제거됨) | 추천 수 검증 | bool·문자열·실수 등을 거부하고 정수 범위 검사 |

### 초기 프로필 기반

`recommend_initial_books()`는 20·30·40·50대 연령대와 12개 선호 장르를 사용합니다.
선택 장르 간 추천 수를 분배하고, 각 장르 안에서는 연령대 일치 → 대출 횟수 내림차순 → 인기 순위 오름차순으로 정렬합니다.
정규화 제목 중복을 제거하며 기본 9권, 최대 20권입니다.
선택 장르에 책이 부족하면 다른 비선택 장르로 채우지 않고 적은 수를 반환합니다. LLM은 사용하지 않습니다.

### 누적 취향 기반

`retrieve_candidates()`는 다음 문자열 배열을 기대합니다.

```json
{
  "preferred_topics": ["인물의 성장"],
  "preferred_elements": ["자연스러운 문장"],
  "disliked_elements": ["느린 전개"],
  "preferred_categories": ["소설"]
}
```

주제·선호 요소를 임베딩하고, 둘 다 없을 때 카테고리를 사용합니다.
읽은 책의 제목이 카탈로그에 매칭되면 취향 유사도와 읽은 책 평균 임베딩 유사도를 0.5씩 혼합합니다.
최종 검색 점수는 `긍정 유사도 - 0.20 × 비선호 유사도 + 카테고리 보너스(일치 시 0.08)`입니다.
최소 긍정 유사도 기본값은 0.30이고, 읽은 ISBN·제목과 후보 중복을 제외합니다.
기본 후보는 최대 50개이며, 후보가 전혀 없으면 `InsufficientCandidatesError`를 발생시킵니다.

`rerank_recommendations()`는 상위 최대 20개 후보에서 기본 9개를 선택합니다.
`use_openai` 또는 `READLOOP_USE_OPENAI`로 LLM 사용 여부를 정하고, 추천 근거가 입력 선호 및 도서 근거에 연결되는지 검사합니다.
API 오류·유효하지 않은 선택은 기본적으로 검색 순위로 보충하며 `rerank_source`에 경로를 남깁니다.
최소 유사도 조건을 통과하지 못한 도서로 추천 수를 억지로 채우지 않습니다.

## Q&A 질문 생성 계약

진입점은 `generate_reading_questions()`입니다.

| 인자 | 현재 동작 |
| --- | --- |
| `book` | `title` 필수. `author`, `category`, `description`, 규칙 분기용 `user_genre` 사용 |
| `preference_profile` | `preferred_topics`, `preferred_elements`, `disliked_elements`, `preferred_categories`의 문자열 배열 |
| `previous_questions` | 문자열 배열. 최근 최대 15개, 각 최대 160자 사용 |
| `answer_type` | `short` 또는 `descriptive` |
| `has_cumulative_profile` | 누적 프로필 분기 보조 값. true만으로 LLM 분기를 보장하지 않음 |
| `client`, `model_name` | OpenAI SDK 형태의 클라이언트 및 모델 주입 |
| `fallback_on_llm_error` | 기본 true. LLM 실패 시 규칙 질문으로 대체 |

### 규칙 분기

위 네 취향 필드 중 유효한 문자열 항목이 없거나 `has_cumulative_profile=False`이면 API를 호출하지 않습니다.
12개 장르와 기타 질문 풀에서 보통 장르 질문 2개·공통 질문 1개를 선정합니다.
제목·장르·답변형의 SHA-256으로 질문 순서를 정하므로 같은 입력은 대체로 같은 결과를 냅니다.
과거 질문과 유사한 후보는 제외합니다. 풀을 소진해 질문 3개를 확보하지 못하면 예외가 발생할 수 있습니다.

### LLM 분기

도서 소개와 취향을 참고해 한국어 질문 3개를 요청합니다.
책소개에 없는 내용을 만들지 않고, 유도·복합 질문과 민감 정보 질문을 피하도록 지시합니다.
취향 필드는 각각 최대 8개, 항목당 100자로 제한합니다.
기본 모델은 `OPENAI_QA_MODEL` 또는 `gpt-4o-mini`이고 `temperature=0.7`, `max_tokens=650`을 직접 지정합니다.
분석 코드의 `JSONClient`, 설정 파일, 호출 trace는 사용하지 않습니다.

질문은 정확히 3개, 각 8~160자, 물음표 종료여야 합니다.
현재 질문·과거 질문의 정규화 문자열에 `SequenceMatcher` 유사도 0.80 이상이면 중복으로 판단합니다.
JSON Schema는 문자열 배열을 요구하지만 개수·길이·중복은 응답 후 검사합니다.
한국어 여부와 단일 문장 여부는 프롬프트 지시이며 코드 검사로 보장하지 않습니다.

질문 검증 실패에는 최대 한 번 다시 생성합니다. JSON 파싱 실패·거절·미완료 응답은 같은 재생성 경로가 아니라 외부 예외 처리로 이동합니다.
SDK에도 `max_retries=1`이 있어 네트워크 재시도와 내용 재생성을 함께 고려해야 합니다.

```json
{
  "answer_type": "descriptive",
  "questions": [
    {"question_id": "Q1", "question": "가장 인상 깊었던 인물은 누구인가요?", "answer_type": "descriptive"},
    {"question_id": "Q2", "question": "문체가 독서 경험에 어떤 영향을 주었나요?", "answer_type": "descriptive"},
    {"question_id": "Q3", "question": "읽고 난 뒤 새롭게 생각한 주제는 무엇인가요?", "answer_type": "descriptive"}
  ],
  "source": "rule_based",
  "model": null
}
```

`source`는 `rule_based`, `openai`, `rule_based_fallback` 중 하나입니다.
`Q1`~`Q3`은 매번 재사용되므로 전체 시스템에서 고유한 질문 ID가 아닙니다.
백엔드가 사용자·도서·질문 세트 ID와 함께 질문 원문을 보관해야 합니다.

### 답변 → 분석 입력

`qa_answers_to_review_text(questions, answers)`는 저장된 질문 3개와 답변 3개를 ID로 맞춥니다.
중복·누락·불일치 ID를 거부하고 각 답변을 앞뒤 공백 제거 후 1~3000자로 제한합니다.
저장된 질문 순서로 다음 텍스트를 반환합니다.

```text
질문: 가장 인상 깊었던 인물은 누구인가요?
사용자 답변: ...
```

결과 문자열을 분석 API의 `review`로 전달할 수 있지만, 현재 연결 코드는 없습니다.
질문 문구까지 분석 입력에 들어가므로 질문에만 있는 취향·감정을 사용자 발언으로 잘못 분석하지 않도록 이식 시 별도 처리해야 합니다.

## 이식 전 핵심 차이

| 항목 | 현재 분석 API | 추천·Q&A 코드 | 이식 시 필요 작업 |
| --- | --- | --- | --- |
| 누적 프로필 | `{user_id, summary}` | 취향 문자열 배열 4개 | 공유 입력 계약 결정 또는 어댑터 |
| 선호·비선호 요소 | 리뷰별 `[{element}]` | `[str]` | 리뷰 결과와 누적 취향을 구분한 변환 |
| 배치 취향 | `preferred_aspects`, `disliked_aspects`, `preferred_topics`, `preferred_emotions`, `summary` | `preferred_elements`, `disliked_elements`, `preferred_categories` 등 | 필드 의미 조정 및 누적 정책. 배치 결과를 누적 프로필로 간주하지 않기 |
| 모델 연결 | 공통 `JSONClient`·설정·추적·재시도 | 독립 OpenAI SDK 호출 | 기존 분석 클라이언트로 주입하도록 수정 |
| API | 분석·프로필 생성만 제공 | Python 함수·CLI | 질문 생성·답변 제출 계약과 라우트 추가 |
| 저장 | 백엔드 담당 | 질문 세트 저장 없음 | 질문 원문·세트 ID·답변·사용자·도서 연결 |

**확인된 동작:** 분석 API 형식의 `{user_id, summary}`를 그대로 전달하면,
`has_cumulative_profile=True`여도 `has_preference_profile()`이 false여서 규칙 질문으로 분기합니다.
`preferred_elements: [{element: ...}]`도 문자열이 아니므로 Q&A에서는 무시되고, 추천 검색에서는 예외가 납니다.
비선호만 있는 프로필은 Q&A에서 LLM 분기가 가능하지만 추천 검색은 긍정 취향이 없어 거부합니다.

먼저 Q&A가 자연어 누적 `summary`를 직접 사용할지, 분석기가 별도의 구조화 누적 취향을 제공할지 결정해야 합니다.
그 후 모델 연결을 공통화하고, 질문·답변용 Pydantic 모델과 API를 추가하는 순서가 적절합니다.
기존 분석 계약 ver.2.1의 `no_evidence`는 유지하되, 질문은 취향의 근거가 아닌 문맥으로 처리하도록 입력·프롬프트를 분리해야 합니다.

## 실행 조건과 확인 범위

현재 `ai/data/`가 없으므로 추천에 필요한 도서 CSV·메타데이터·임베딩 파일을 별도로 받아야 합니다.
추천 코드의 `PROJECT_ROOT`는 파일 기준 `ai/`이고 데이터 경로는 `ai/data/processed/`, `ai/data/embeddings/`로 해석됩니다.
의존성은 경로에 따라 pandas, numpy, sentence-transformers, openai가 필요하며 현재 분석/API requirements에는 포함되어 있지 않습니다.

확인 완료:

- 5개 Python 파일 구문 검사
- 12개 장르 + 기타 × 단답형·서술형: 26개 규칙 분기에서 질문 3개 반환
- 모의 클라이언트로 구조화 취향의 LLM 분기 확인
- 자연어 누적 프로필이 규칙 분기로 빠지는 현상 재현
- 저장된 질문·답변을 독후감 텍스트로 변환 확인

실제 LLM 호출, 전체 도서 데이터 기반 추천 품질·성능, 백엔드 저장 및 API 이식은 아직 수행하지 않았습니다.
