# ReadLoop AI REST API

## RunYourAI API로 실행

RunYourAI 키와 전용 설정을 지정하면 OpenAI·Claude·Gemini 등 라우터에서 지원하는 모델을 사용할 수 있습니다. CMD에서 저장소 루트를 기준으로 실행합니다.

```cmd
set "RUNYOUR_API_KEY=실제_RunYourAI_키"
set "READLOOP_CONFIG=ai/analysis/configs/runyourai.json"
.venv\Scripts\python.exe -m uvicorn ai.api.app:app --host 0.0.0.0 --port 8000 --workers 1
```

기본 모델은 `openai/gpt-6-sol`입니다. 모델 변경은 `runyourai.json`의 `llm.model`에 콘솔의 정확한 모델 ID를 입력한 뒤 서버를 재시작합니다. 단건 분석·프로필 API의 요청과 응답 구조는 동일하며 `evidence`는 출력하지 않습니다. 기존 OpenAI·Ollama 설정은 변경하지 않습니다. 자세한 내용은 [RunYourAI 전용 문서](../analysis/README_RunYourAI.md)를 참고하세요.

## OpenAI API로 실행

기본 Ollama 대신 OpenAI를 사용하려면 다음 환경 변수를 설정하고 서버를 시작합니다.
OpenAI 사용 시 로컬 Ollama 설치나 실행은 필요하지 않습니다.

```powershell
$env:OPENAI_API_KEY = "<OpenAI API key>"
$env:READLOOP_CONFIG = "ai/analysis/configs/openai.json"
.venv/Scripts/python.exe -m uvicorn ai.api.app:app --host 0.0.0.0 --port 8000 --workers 1
```

단일 독후감 분석과 7개 독후감 프로필 생성 모두 기존 요청 형식을 그대로 사용합니다.
응답 `metadata`에는 `provider: "chat_completions"`, `model: "gpt-6-luna"`,
`taxonomy_version: 2`가 표시됩니다. 모델은 설정 파일의 `llm.model`에서 변경합니다.
`READLOOP_OLLAMA_ENDPOINT`는 Ollama 설정에만 적용됩니다.

백엔드가 독후감 JSON을 POST하면 Qwen3 8B가 분석 결과와 프로필을 JSON으로 반환합니다.
AI 서버는 DB를 사용하거나 결과를 파일에 저장하지 않습니다. 백엔드는 성공 응답을 받은 뒤
사용자·독후감 ID를 기준으로 자신의 DB에 저장합니다.

## 실행

저장소 루트에서 실행합니다. Python 3.11 이상과 Ollama가 필요합니다.

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r ai/api/requirements.txt
ollama pull qwen3:8b
# Ollama가 실행 중이어야 합니다. 필요하면 다른 터미널에서 ollama serve 실행
.venv/Scripts/python.exe -m uvicorn ai.api.app:app --host 0.0.0.0 --port 8000 --workers 1
```

Swagger: `http://localhost:8000/docs`, OpenAPI: `http://localhost:8000/openapi.json`.
`GET /health`는 API 프로세스 상태만 확인하며 Ollama 연결이나 모델 설치를 보장하지 않습니다.
현재 API에는 인증이 없으므로 백엔드에서 접근하는 내부 네트워크에 배치합니다.

기본 설정은 `ai/analysis/configs/qwen3-8b.json`입니다. taxonomy v2, 평점 참고,
JSON Schema 강제 출력과 Ollama 컨텍스트 16384를 사용합니다. 모든 설정의 최대 출력은 8192토큰,
호출별 제한은 150초이며 단건·7개 window 모두 검증 오류·timeout·연결 오류에 최대 1회 재시도합니다. 응답 스키마 검증은 유지합니다.
선택적으로 아래 환경 변수를 설정할 수 있습니다.

```powershell
$env:READLOOP_OLLAMA_ENDPOINT = "http://localhost:11434/api/chat"
$env:READLOOP_LLM_TIMEOUT_SECONDS = "150"
# 다른 Ollama taxonomy v2 설정 파일을 사용할 때
$env:READLOOP_CONFIG = "ai/analysis/configs/qwen3-8b.json"
```

## 단건 분석: POST /v1/reviews/analyze

```json
{
  "user_id": "u1",
  "review_id": "r1",
  "book_id": "b1",
  "review": "인물의 변화가 인상적이었고 문장이 아름다웠다.",
  "rating": 5
}
```

`book_id`와 `rating`은 생략하거나 null로 보낼 수 있습니다. 평점 범위는 1–5입니다.
ID는 문자열로 전달합니다. 독후감은 공백 제외 1–12000자이며 알 수 없는 필드는 거부합니다.
응답 예시(모델 결과는 입력에 따라 달라집니다):

```json
{
  "user_id": "u1",
  "review_id": "r1",
  "book_id": "b1",
  "analysis": {
    "sentiment": "positive",
    "emotions": ["Interest"],
    "aspects": [
      {"category": "AUTHOR_STYLE", "target": "문장", "sentiment": "positive"}
    ],
    "reader_responses": [],
    "preferred_elements": [{"element": "아름다운 문장"}],
    "disliked_elements": [],
    "preferred_themes": [],
    "summary": "인물의 변화와 아름다운 문장을 긍정적으로 평가했다."
  },
  "metadata": {"provider": "ollama", "model": "qwen3:8b", "taxonomy_version": 2}
}
```

단건 분석과 프로필 생성 API는 같은 분석 출력 구조를 사용합니다.

| `analysis` 필드 | 출력 구조 |
| --- | --- |
| `sentiment` | `positive`, `neutral`, `negative`, `mixed` 중 하나 |
| `emotions` | 감정 Enum 문자열 배열 |
| `aspects` | `{category, target, sentiment}` 배열 |
| `reader_responses` | `{category}` 배열 |
| `preferred_elements` | `{element}` 배열 |
| `disliked_elements` | `{element}` 배열 |
| `preferred_themes` | `{theme}` 배열 |
| `summary` | 독후감별 분석 요약 문자열 |

해당 항목이 없으면 배열은 `[]`입니다. **모든 분석 항목에서 `evidence` 필드를 출력하지 않으며,
근거 문구 추출·원문 일치 검증도 수행하지 않습니다.** 분류 Enum과 필수 필드·타입 검증은 유지합니다.
응답에는 독후감 원문, 모델 내부 호출 기록, 프롬프트를 포함하지 않습니다.

## 프로필 생성·갱신: POST /v1/profiles/generate

동일 사용자의 독후감 **정확히 7개**를 전달합니다. 기존 분석 파이프라인의 배치 단위를 유지합니다.
`review_id`는 배치 안에서 중복될 수 없습니다.

```json
{
  "user_id": "u1",
  "reviews": [
    {"review_id": "r1", "review": "인물의 변화가 좋았다.", "rating": 5},
    {"review_id": "r2", "review": "문장이 아름다웠다.", "rating": 5},
    {"review_id": "r3", "review": "전개가 느려 아쉬웠다.", "rating": 2},
    {"review_id": "r4", "review": "우정에 대해 생각하게 됐다.", "rating": 4},
    {"review_id": "r5", "review": "결말의 반전이 놀라웠다.", "rating": 4},
    {"review_id": "r6", "review": "인물의 선택에 공감했다.", "rating": 5},
    {"review_id": "r7", "review": "대사가 오래 기억에 남았다.", "rating": 4}
  ],
  "existing_profile": {"user_id": "u1", "summary": "역사와 인물의 성장을 선호하는 독자이다."}
}
```

처음 생성할 때는 `existing_profile`을 생략하거나 null로 전달합니다. 갱신할 때는 백엔드 DB에
저장된 기존 프로필을 전달하며, 프로필의 `user_id`는 요청의 사용자와 같아야 합니다.

응답 필드:

| 필드 | 내용 / DB 저장 대상 |
| --- | --- |
| `user_id` | 사용자 ID |
| `review_analyses` | 입력 순서의 7개 `{review_id, book_id, analysis}`. 독후감별 분석 저장 |
| `batch_summary` | 이번 7개에서 관찰한 `preferred_aspects`, `disliked_aspects`, `preferred_topics`, `preferred_emotions`, `summary` |
| `profile` | 누적 프로필 `{user_id, summary}`. 사용자 프로필 갱신 |
| `metadata` | 모델·provider·taxonomy 버전 |

7개 독후감 전체와 기존 프로필을 하나의 입력으로 전달합니다. **최초 호출 실패 시 최대 1회 재시도**합니다.
같은 응답에서 독후감별 분석 7개, 이번 window의 취향 집계, 누적 프로필을 함께 생성합니다.
window=7은 모델이 한 번에 분석하는 독후감 수입니다. 반환 ID 순서와 출력 스키마·Enum을 검증하며,
출력이 잘못되면 7개 전체를 최대 1회 다시 생성하고 최종 실패 시 오류로 종료합니다. 부분 결과는 반환하지 않습니다.
백엔드는 200 응답 후 분석과 프로필을 DB 트랜잭션으로 저장하고, 사용자별 동시 프로필
갱신을 직렬화하거나 버전 검사로 기존 프로필이 덮어써지는 것을 방지해야 합니다.

## 오류와 운영

| HTTP | 의미 |
| --- | --- |
| 422 | 입력 스키마 위반, 중복 ID, 다른 사용자의 기존 프로필 |
| 502 | 모델 HTTP 오류 또는 재시도 후에도 잘못된 출력 |
| 503 | Ollama 연결 불가(`MODEL_UNAVAILABLE`) 또는 다른 요청 처리 중(`MODEL_BUSY`) |
| 504 | 개별 모델 호출 시간 초과(`MODEL_TIMEOUT`) |

추론 오류 형식은 `{"detail": {"code": "MODEL_TIMEOUT", "message": "..."}}`입니다.
422 오류는 FastAPI 기본 검증 오류 배열을 사용합니다. 바쁜 경우 `Retry-After: 5`를 반환합니다.
한 프로세스에서 추론 요청 하나만 처리합니다. 모델 과부하를 피하도록 `--workers 1`을 사용합니다.
서버는 작업 큐나 결과 캐시가 없는 동기 응답 API입니다. 요청을 다시 보내면 모델을 다시 호출합니다.
백엔드는 ID 기준 upsert로 중복 저장을 방지해야 합니다.

150초는 모델 HTTP 호출별 제한이며 재시도 포함 전체 요청은 약 300초와 처리 오버헤드가 걸릴 수 있습니다. 프로필 요청은 한 번에 7개 분석과 프로필을 생성하므로
백엔드 HTTP 클라이언트와 프록시의 대기 시간도 함께 설정합니다.
최대 입력 글자 수가 모델 컨텍스트 적합성을 보장하지는 않습니다. 긴 독후감 7개와 출력은 단일 호출의
Ollama의 16384 토큰 컨텍스트를 넘을 수 있으므로 입력 길이를 줄이거나 서버 설정의 컨텍스트를 조정합니다.

## 검증

```powershell
.venv/Scripts/python.exe -m pip install -r ai/api/requirements-dev.txt
.venv/Scripts/python.exe -m unittest discover -s ai/api/tests -v
.venv/Scripts/python.exe -m unittest discover -s ai/analysis/tests -v
```

API 테스트는 모델 응답을 대체해 계약, 검증, 오류 응답, 프로필 갱신, 동시 요청 제한을 확인합니다.
실제 모델 품질과 Ollama 연결은 모델을 실행한 환경에서 `/docs`의 POST 요청으로 확인합니다.
