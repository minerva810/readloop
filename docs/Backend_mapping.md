# Backend mapping

백엔드와 ReadLoop AI REST API 사이의 요청·응답 및 저장 책임을 정리합니다.
현재 계약은 **ver.2.1: taxonomy2 + no_evidence**입니다.
구현 기준: [app.py](../ai/api/app.py), [API 스키마](../ai/api/schemas.py),
[분석 출력 스키마](../ai/analysis/schemas/output_schema.py).
이전과의 차이는 [버전 관리](VERSION_HISTORY.md)를 참고하세요.

## 실행과 연결

명령은 저장소 루트에서 실행하며 Python 3.11 이상이 필요합니다.

```powershell
.venv/Scripts/python.exe -m pip install -r ai/api/requirements.txt
$env:OPENAI_API_KEY = "<OpenAI API key>"
$env:READLOOP_CONFIG = "ai/analysis/configs/openai.json"
.venv/Scripts/python.exe -m uvicorn ai.api.app:app --host 0.0.0.0 --port 8000 --workers 1
```

| 선택 | 설정 파일 | 연결·인증 |
| --- | --- | --- |
| 기본 Ollama | `ai/analysis/configs/qwen3-8b.json` | Ollama 실행 및 모델 설치 필요 |
| OpenAI | `ai/analysis/configs/openai.json` | `OPENAI_API_KEY` |
| RunYourAI | `ai/analysis/configs/runyourai.json` | `RUNYOUR_API_KEY`; [전용 문서](analysis/README_RunYourAI.md) 참고 |

REST API 모델은 설정의 `llm.model`에서 변경한 후 서버를 재시작합니다.
CLI 전용 `--model`은 uvicorn 명령에 적용되지 않습니다.
`READLOOP_LLM_TIMEOUT_SECONDS`는 호출별 제한을 변경하며,
`READLOOP_OLLAMA_ENDPOINT`는 Ollama 설정에만 적용됩니다.
세부 옵션은 [모델 설정](analysis/configs/README.md)을 참고하세요.

- Swagger: `http://localhost:8000/docs`
- OpenAPI: `http://localhost:8000/openapi.json`
- `GET /health`: `{"status":"ok","model":"<선택한 모델>"}`. 모델 연결 검사나 추론은 하지 않습니다.

현재 API에는 인증, DB, 작업 큐, 결과 캐시가 없습니다. 백엔드가 접근하는 내부 네트워크에 배치합니다.

## 단일 독후감 분석

`POST /v1/reviews/analyze`

```json
{
  "user_id": "u1",
  "review_id": "r1",
  "book_id": "b1",
  "review": "인물의 변화가 인상적이고 문장이 자연스러웠다.",
  "rating": 5
}
```

| 요청 필드 | 필수 | 검증·매핑 |
| --- | --- | --- |
| `user_id` | O | 사용자 ID, 문자열 1~128자 |
| `review_id` | O | 독후감 ID, 문자열 1~128자 |
| `book_id` | X | 도서 ID, 문자열 1~128자 또는 null |
| `input_type` | X | `review`(기본값) 또는 `qna` |
| `review` | 조건부 | `review` 선택 시 필수. 앞뒤 공백 제거 후 1~12000자 |
| `qna` | 조건부 | `qna` 선택 시 필수. 저장된 질문 3개와 사용자 답변 3개 |
| `rating` | X | 1~5의 숫자 또는 null; 감성 정답 라벨로 취급하지 않음 |

`review`와 `qna`를 동시에 보내거나 선택한 입력을 누락하면 422입니다.
`input_type` 생략 시 기존 독후감 요청이 그대로 동작합니다.
정의되지 않은 필드는 거부합니다. 모델에는 선택한 사용자 입력과 존재하는 평점이 전달되며,
`user_id`, `book_id`는 백엔드 식별·응답 연결에 사용합니다.
응답 예시의 분석 내용은 추론에 따라 달라집니다.

```json
{
  "user_id": "u1",
  "review_id": "r1",
  "book_id": "b1",
  "input_type": "review",
  "analysis": {
    "sentiment": "positive",
    "emotions": ["Interest"],
    "aspects": [{"category": "AUTHOR_STYLE", "target": "문장", "sentiment": "positive"}],
    "reader_responses": [],
    "preferred_elements": [{"element": "자연스러운 문장"}],
    "disliked_elements": [],
    "preferred_themes": [],
    "summary": "인물의 변화와 자연스러운 문장을 긍정적으로 평가했다."
  },
  "metadata": {"provider": "chat_completions", "model": "gpt-6-luna", "taxonomy_version": 2}
}
```

백엔드는 `user_id`, `review_id`, `book_id`로 원본을 연결하고 `analysis`를 독후감 분석으로 저장합니다.
`metadata`의 provider·model·taxonomy_version도 함께 기록합니다.
응답에는 `input_type`도 포함되므로 입력 경로를 기록할 수 있습니다.

## Q&A 답변을 같은 분석 API에 전달

독후감 작성이 어려운 사용자는 질문에 답변하는 방식으로 기록합니다.
백엔드는 직접 작성한 독후감과 Q&A 답변 중 **하나**를 선택해 같은 `/v1/reviews/analyze`에 전달합니다.
Q&A 3개 답변의 묶음은 하나의 `review_id`를 가진 독서 기록입니다.

```json
{
  "user_id": "u1",
  "review_id": "r2",
  "book_id": "b1",
  "input_type": "qna",
  "rating": 4,
  "qna": {
    "question_set_id": "set-1",
    "questions": [
      {"question_id": "Q1", "question": "어떤 감정을 느꼈나요?", "question_type": "emotion", "answer_type": "descriptive"},
      {"question_id": "Q2", "question": "가장 마음에 든 요소는 무엇인가요?", "question_type": "aspect", "answer_type": "descriptive"},
      {"question_id": "Q3", "question": "어떤 부분이 아쉬웠나요?", "question_type": "evaluation", "answer_type": "descriptive"}
    ],
    "answers": [
      {"question_id": "Q1", "answer": "후련했어요."},
      {"question_id": "Q2", "answer": "짧고 담백한 문장이요."},
      {"question_id": "Q3", "answer": "아쉬운 점은 없었어요."}
    ]
  }
}
```

질문 원문·유형은 백엔드가 저장된 질문 세트에서 복원하고 사용자 입력으로 덮어쓰지 않습니다.
AI 서버는 질문·답변의 개수, ID 중복·일치, 유형·답변 길이를 검사하지만 DB의 소유권을 조회하지 않습니다.
`question_set_id`는 선택 필드이며 질문 세트의 사용자·도서 소유권 확인은 백엔드 책임입니다.
질문은 8~160자, 답변은 공백 제거 후 1~3000자이며, 한 세트의 `answer_type`은 같아야 합니다.
답변 배열 순서는 달라도 ID로 연결하고 저장된 질문 순서로 분석합니다.

LLM에는 질문과 답변을 구조화해 전달하며, 질문·유형은 해석 문맥으로만 사용하도록 지시합니다.
질문에 제시된 감정·선호를 사용자 의견으로 추정하지 않고 **사용자의 답변만 분석 대상**으로 삼습니다.
분석 결과는 기존 `analysis` 구조와 동일하며 `input_type: "qna"`를 반환합니다.
새로 독후감 문장을 생성해 다시 분석하는 중간 단계는 없습니다.
상세 모델 정의는 [Q&A 스키마](../ai/qa/schemas.py)와 [Q&A 문서](qa/README.md)를 참고하세요.

## 공통 분석 구조

단일 분석과 프로필 API의 리뷰별 `analysis`는 같은 구조를 사용합니다.

| 필드 | 형식 |
| --- | --- |
| `sentiment` | `positive`, `neutral`, `negative`, `mixed` 중 하나 |
| `emotions` | [taxonomy2](../ai/analysis/schemas/taxonomy_v2.py)의 Emotion 문자열 배열 |
| `aspects` | `{category, target, sentiment}` 배열; category는 taxonomy2 AspectCategory |
| `reader_responses` | `{category}` 배열; category는 taxonomy2 ReaderResponse |
| `preferred_elements` | `{element}` 배열 |
| `disliked_elements` | `{element}` 배열 |
| `preferred_themes` | `{theme}` 배열 |
| `summary` | 비어 있지 않은 리뷰 분석 요약 문자열 |

해당 항목이 없으면 배열은 `[]`입니다. 모든 항목에서 `evidence`를 추출·반환하지 않으며,
근거 문자열의 원문 일치 검사도 수행하지 않습니다. 모델이 `evidence`를 추가하면 스키마 검증에서 거부합니다.
필수 필드·타입·Enum 검증은 유지합니다. 응답에 원문, 프롬프트, 내부 호출 기록은 포함하지 않습니다.

## 7개 독후감으로 프로필 생성·갱신

`POST /v1/profiles/generate`

```json
{
  "user_id": "u1",
  "reviews": [
    {"review_id": "r1", "book_id": "b1", "review": "인물의 변화가 좋았다.", "rating": 5},
    {"review_id": "r2", "review": "문장이 자연스러웠다.", "rating": 5},
    {"review_id": "r3", "review": "전개가 느려 아쉬웠다.", "rating": 2},
    {"review_id": "r4", "review": "우정에 대해 생각하게 됐다.", "rating": 4},
    {"review_id": "r5", "review": "결말이 놀라웠다.", "rating": 4},
    {"review_id": "r6", "review": "인물의 선택에 공감했다.", "rating": 5},
    {"review_id": "r7", "review": "대사가 오래 기억에 남았다.", "rating": 4}
  ],
  "existing_profile": {"user_id": "u1", "summary": "인물의 성장을 선호하는 독자다."}
}
```

- `reviews`는 정확히 7개이며 `review_id`는 요청 안에서 중복될 수 없습니다.
- 각 리뷰의 제약은 단일 요청과 같으며 사용자 ID는 최상위 `user_id`로 전달합니다.
- 각 기록에 `input_type`을 지정할 수 있으며 독후감·Q&A 기록을 섞어 정확히 7개 전달할 수 있습니다. 답변 3개 묶음이 기록 1개입니다.
- 최초 생성은 `existing_profile`을 생략하거나 null로 전달합니다.
- 갱신 시 백엔드 DB의 최신 `{user_id, summary}`를 전달하며, 사용자 ID가 요청과 같아야 합니다.
- API는 기존 프로필을 자동 조회하거나 사용자별 과거 요청을 기억하지 않습니다.

| 응답 필드 | 구조 | 백엔드 매핑 |
| --- | --- | --- |
| `user_id` | 문자열 | 사용자 식별 |
| `review_analyses` | 입력 순서의 7개 `{review_id, book_id, input_type, analysis}` | 각 기록의 분석 저장 |
| `batch_summary` | `{preferred_aspects, disliked_aspects, preferred_topics, preferred_emotions, summary}` | 이번 7개 리뷰에서 관찰한 취향 저장 |
| `profile` | `{user_id, summary}` | 사용자 누적 프로필 갱신 |
| `metadata` | `{provider, model, taxonomy_version}` | 모델·분류 체계 기록 |

`batch_summary`의 앞 네 필드는 문자열 배열이고 `summary`는 문자열입니다.
`preferred_emotions`는 Emotion Enum을 사용합니다.
모델에는 7개 리뷰와 기존 프로필 요약을 한 번에 전달하며 같은 응답에서 리뷰 분석·취향 집계·누적 프로필을 생성합니다.
반환 리뷰 ID 순서와 스키마를 검증하고 최종 실패 시 부분 성공 결과를 반환하지 않습니다.

백엔드는 200 응답 이후 리뷰 분석과 프로필을 DB 트랜잭션으로 저장하는 것이 좋습니다.
동일 사용자 프로필 갱신은 직렬화하거나 DB 버전 검사로 오래된 프로필이 덮어쓰는 것을 막아야 합니다.
요청을 재전송하면 모델을 다시 호출하므로 ID 기반 upsert로 중복 저장을 방지합니다.

## 오류와 운영 제한

| HTTP | code | 의미 |
| --- | --- | --- |
| 422 | FastAPI 기본 검증 오류 배열 | 잘못된 입력, 중복 ID, 다른 사용자의 기존 프로필 |
| 502 | `MODEL_INVALID_RESPONSE` | 모델 HTTP 오류 또는 유효하지 않은 출력 등 |
| 503 | `MODEL_UNAVAILABLE` | 연결 실패 |
| 503 | `MODEL_BUSY` | 프로세스가 다른 추론 요청 처리 중; `Retry-After: 5` |
| 504 | `MODEL_TIMEOUT` | 모델 호출 시간 초과 |

추론 오류 본문은 `{"detail":{"code":"MODEL_TIMEOUT","message":"..."}}` 형식입니다.
한 프로세스에서 추론 요청 하나만 처리하므로 `--workers 1`로 실행합니다.
재시도 횟수는 설정의 `max_retries`를 따르며 현재 표준 설정은 1회입니다.
재시도 대상은 검증 오류·timeout·연결 오류이고 모든 HTTP 오류를 자동 재시도하는 것은 아닙니다.
호출별 timeout은 현재 표준 설정에서 150초이므로 백엔드 HTTP 클라이언트와 프록시의 대기 시간은
재시도 및 처리 시간을 고려해야 합니다. 입력 최대 길이와 모델 컨텍스트 수용량은 별개입니다.

## 검증과 버전 식별

```powershell
.venv/Scripts/python.exe -m pip install -r ai/api/requirements-dev.txt
.venv/Scripts/python.exe -m unittest discover -s ai/api/tests -v
```

API 테스트는 모의 모델을 사용하며 실제 모델 연결·품질은 검증하지 않습니다.
현재 `/v1` 경로와 OpenAPI `version="1.0.0"`은 분석 변경 이력의 ver.2.1과 별개입니다.
응답의 `taxonomy_version: 2`와 설정의 정수 `version: 2` 역시 taxonomy2를 뜻합니다.
no_evidence 적용을 위해 설정에 `2.1`을 넣지 않습니다.
