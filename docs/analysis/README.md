# ReadLoop AI 분석

## OpenAI API 사용

`configs/openai.json`을 선택하면 기존 분석 흐름에서 OpenAI Chat Completions API를 사용합니다.
기본 모델은 `gpt-6-luna`이며, CLI의 `--model`로 변경할 수 있습니다.
`--model`을 생략하면 설정 파일의 `llm.model`을 사용합니다.
API 키는 설정 파일에 넣지 않고 실행 프로세스의 `OPENAI_API_KEY` 환경 변수로 전달합니다.

```powershell
$env:OPENAI_API_KEY = "<OpenAI API key>"
.venv/Scripts/python.exe -m ai.analysis.scripts.run --config ai/analysis/configs/openai.json --model gpt-6-luna --input ai/analysis/data/samples/input_example.jsonl --output ai/analysis/runs/openai-window-001.jsonl
```

`--validate-only`를 추가하면 API 호출 없이 설정과 입력만 검증합니다.
`--model`은 `--config`를 하나 지정한 경우에 사용합니다. 모델 ID를 그대로 전달하며,
provider·endpoint·생성 옵션은 선택한 설정을 유지합니다. 모델별 지원 옵션은 설정에서 조정하세요.
OpenAI 설정은 JSON Schema 출력, 평점 참고, taxonomy v2를 사용합니다.
7개 리뷰 window는 프로필 생성을 포함해 한 번에 처리하며 실패 시 최대 1회 재시도합니다.
추가 SDK 설치 없이 기존 HTTP 클라이언트를 사용합니다.

공식 요청 형식: [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).

동일 사용자의 독후감 **7개 전체를 모델에 한 번에 전달**합니다. 한 번의 응답에서 다음을 함께 생성합니다.

1. 독후감 7개의 구조화된 분석과 개별 요약
2. 이번 세트 전체의 취향 집계 `batch_summary`
3. 사용자 프로필 생성·갱신 `profile`

`window=7`은 모델이 한 번에 읽는 독후감 수입니다. CLI의 `AnalysisPipeline`과 REST API는
`core/analyzer.py`의 `WindowAnalyzer`를 함께 사용합니다. window 요청은 검증 실패를 포함해
모델 최초 호출 실패 시 최대 1회 재시도합니다.

## 설치와 실행

Python 3.11 이상, Ollama와 사용할 모델이 필요합니다. 저장소 루트에서 실행하세요.

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r ai/analysis/requirements.txt
ollama pull qwen3:8b
# Ollama가 실행 중이 아니면 다른 터미널에서 ollama serve
.venv/Scripts/python.exe -m ai.analysis.scripts.run --config ai/analysis/configs/qwen3-8b.json --input ai/analysis/data/samples/input_example.jsonl --output ai/analysis/runs/window-001.jsonl
```

입력·설정만 검증하려면 `--validate-only`를 추가합니다. 이 경우 모델 호출과 결과 파일 생성은 없습니다.
기존 출력 파일은 덮어쓰지 않으므로 실행마다 다른 출력 경로를 사용합니다.
백엔드 REST 연동은 [API 문서](../Backend_mapping.md)를 참고하세요.

## Window 입력 JSONL

한 줄에 사용자 한 명의 window JSON 객체를 전달합니다.

| 필드 | 형식 |
| --- | --- |
| `user_id` | 사용자 ID 문자열 |
| `window_id` | 세트 ID 문자열 |
| `reviews` | 정확히 7개 독후감 객체 |
| `existing_profile` | 최초 생성은 생략 또는 null. 갱신은 `{user_id, summary}` |

각 독후감 객체에는 `review_id`, `title`, `author`, `page_range: {start, end}`, `date: "YYYY-MM-DD"`,
`rating`(1–5), `review`를 전달합니다. 선택 필드는 `user_id`, `book_id`입니다.
입력 예시는 `data/samples/input_example.jsonl`을 참고하세요.

기존 프로필이 있다면 **같은 입력 window**에 다음 필드를 넣습니다. 별도 프로필 생성 호출은 필요 없습니다.

```json
"existing_profile": {
  "user_id": "U0001",
  "summary": "인물의 성장과 섬세한 문장 표현을 선호하는 독자이다."
}
```

`existing_profile.user_id`는 해당 window의 `user_id`와 같아야 합니다. 기존 프로필의 근거 있는
취향을 유지하고 이번 7개 기록을 통합하도록 모델에 지시합니다. 기존 프로필이 없으면 이번 세트로
최초 프로필을 생성합니다. 여러 window를 실행할 때 기존 프로필을 각 입력에 명시적으로 전달해야 하며,
서버가 다른 window의 프로필을 자동으로 연결하지는 않습니다.

window 안에서 독후감 ID가 중복되면 거부하며, 입력 파일에서 같은 사용자의 독후감을 여러 window에
재사용할 수 없습니다. 모델에는 독후감 ID, 원문, 설정에 따른 평점과 기존 프로필 요약을 전달합니다.
책 제목이나 저자 정보로 외부 지식을 추가하지 않습니다.

## 결과 JSONL

각 window 결과에는 사용자·window ID, 메타데이터, 처리 상태와 다음 필드가 있습니다.

| 필드 | 내용 |
| --- | --- |
| `execution_mode` | `window_once` |
| `review_results` | 입력 순서의 7개 분석 결과. 각 결과는 `review_id`, `status`, `analysis` 포함 |
| `batch_summary` | 이번 7개에서 관찰한 취향: 선호·비선호 요소, 주제, 선호 감정, 요약 |
| `profile` | 사용자 누적 프로필 `{user_id, summary}` |
| `output` | 사용자·window ID, `review_analyses`, `batch_summary`, `profile` |
| `batch_status`, `profile_status` | 성공 시 모두 `ok`, 추론 실패 시 모두 `error` |
| `llm_calls` | 신규 추론은 1개 호출 기록. 완료 window 재사용은 0개 |
| `window_input_sha256` | 입력·기존 프로필·프롬프트·스키마·모델 설정의 재사용 검증용 해시 |

각 분석의 `analysis`는 감성 `sentiment`, 감정 `emotions`, 평가 요소 `aspects`, 독자 반응
`reader_responses`, `preferred_elements`, `disliked_elements`, `preferred_themes`, 개별 `summary`를 포함합니다.
근거 `evidence`는 반드시 **그 독후감의 원문**에 포함된 연속 문자열이어야 합니다. 다른 독후감의
근거가 섞이거나 반환 ID 순서가 다르면 전체 window를 실패로 처리합니다.

모델 실패, 출력 잘림, 스키마 위반 또는 근거 검증 실패 시 부분 결과를 저장하지 않습니다.
7개의 `review_results`를 모두 오류 상태로 기록하며, 성공한 `output`·프로필·집계는 반환하지 않습니다.
파일 자체에는 실패 원인과 호출 기록이 남으므로 로그 접근은 운영 환경에 맞게 관리합니다.

## 모델 설정

`configs/qwen3-8b.json`의 기본 모델은 `qwen3:8b`입니다. Llama, Gemma 비교 설정도 제공합니다.
Ollama와 Chat Completions 호환 provider를 지원합니다.

| 설정 | 의미 |
| --- | --- |
| `version` | taxonomy 1 또는 2. 현재 모델 설정은 2 |
| `prompt_language` | `ko` 또는 `en` |
| `input_policy` | `review_only`: 평점 제외. `review_rating`: 평점 참고 |
| `llm.model`, `llm.endpoint` | 모델명과 추론 HTTP 주소 |
| `llm.response_format` | `json_schema` 필수. Ollama format / API strict JSON Schema 사용 |
| `llm.max_tokens` | 전체 window 응답의 출력 한도. 공통 8192 |
| `llm.context_length` | Ollama 설정은 16384. API 모델은 제공자 한도 사용 |
| `llm.timeout_seconds` | 호출별 제한. 공통 150초 |
| `max_retries` | 단건·window 공통 1. 최초 호출 포함 최대 2회 |
| `batch_analysis`, `aggregate_profile` | 과거 설정 호환용. window는 값과 관계없이 세 결과를 함께 생성 |

`aggregate_profile: true`와 `batch_analysis: false` 조합에서는 과거 소비자를 위해 `output.preference_profile`에
이번 세트의 구조화된 취향 집계도 포함합니다. 누적 자연어 프로필은 항상 별도 `profile`에 있습니다.

7개 원문·스키마·응답이 모두 같은 모델 컨텍스트를 사용합니다. 긴 독후감이나 상세한 응답은 기본
한도를 넘을 수 있으므로 실행 환경에 맞춰 컨텍스트·출력 한도·timeout을 조정하세요.
출력이 잘리면 성공으로 처리하지 않고 실패를 기록합니다.

## 재개 실행

```powershell
.venv/Scripts/python.exe -m ai.analysis.scripts.run --config ai/analysis/configs/qwen3-8b.json --input ai/analysis/data/samples/input_example.jsonl --resume ai/analysis/runs/window-001.jsonl --output ai/analysis/runs/window-002.jsonl
```

현재 입력·기존 프로필·모델 설정과 일치하고 모든 결과가 검증되는 완료 window는 모델 호출 없이
재사용합니다. 실패·부분 결과·과거 개별 호출 결과는 **7개 전체를 한 번의 호출로 재분석**합니다.
개별 리뷰만 재사용하거나 집계만 따로 호출하지 않습니다. 재사용 검증을 통과하지 못해도 추론을
여러 번 호출하지 않습니다. `previous_metadata`, `previous_llm_calls`로 이전 실행 정보를 보존합니다.

`--resume`은 단일 모델의 windows 입력에서만 사용할 수 있습니다. 입력 파일 해시·사용자·window·독후감 ID,
taxonomy, 모델과 주요 설정을 확인하며 다른 입력 파일을 사용하면 거부합니다.

## 모델 비교와 평가

```powershell
.venv/Scripts/python.exe -m ai.analysis.scripts.run --config ai/analysis/configs/llama3.1-8b.json ai/analysis/configs/qwen3-8b.json ai/analysis/configs/gemma4-e4b.json ai/analysis/configs/gemma3-12b.json --input ai/analysis/data/samples/input_example.jsonl --output-dir ai/analysis/runs/four-models-01
.venv/Scripts/python.exe -m ai.analysis.scripts.evaluate --gold path/to/gold.jsonl --predictions ai/analysis/runs/four-models-01/llama3-1-8b.jsonl ai/analysis/runs/four-models-01/qwen3-8b.jsonl ai/analysis/runs/four-models-01/gemma4-e4b.jsonl ai/analysis/runs/four-models-01/gemma3-12b.jsonl --output ai/analysis/runs/four-models-01/comparison.json
```

정답 gold는 `user_id`, `window_id`, `review_analyses`를 포함합니다. 분류 평가 gold에는 `summary`와
취향 필드를 생략할 수 있습니다. 분류 F1·정확도·근거 일치와 실패율·시간·토큰 사용량을 보고하며,
자연어 프로필의 내용 품질을 자동 채점하지는 않습니다. 입력·프롬프트·코드·생성 조건의 차이도 표시합니다.

## 독립 리뷰 데이터셋과 기존 유틸리티

`--input-format reviews`는 사용자 window가 없는 벤치마크용 별도 모드입니다. JSONL 각 줄의
`review` 또는 `text`, 선택적인 `review_id`·`rating`을 읽고 리뷰별로 호출합니다. 이 모드에서는
세트 취향 집계나 사용자 프로필을 생성하지 않습니다.

`prepare_profile_input.py`, `profile_summary.py`, `scripts/profile_summary.aggregate()`는 과거 저장된 결과를
다루는 별도 유틸리티로 유지합니다. 새 window 실행과 REST API는 이들을 후속 모델 호출에 사용하지 않습니다.
`profile_summary`를 수동 실행하면 별도의 모델 호출이 발생합니다.

과거의 성공한 Batch Summary로 프로필을 생성할 때는 입력 파일을 먼저 준비합니다.
`successful-analysis.jsonl`은 `batch_status: "ok"`이고 `batch_summary`가 있는 실제 결과 파일로 바꾸세요.
실패한 분석 파일로는 프로필 입력을 만들 수 없습니다.

```powershell
python -m ai.analysis.scripts.prepare_profile_input --input successful-analysis.jsonl --output ai/analysis/runs/qwen3-8b/profile_input_01.json
python -m ai.analysis.scripts.profile_summary --config ai/analysis/configs/qwen3-8b.json --input ai/analysis/runs/qwen3-8b/profile_input_01.json --output ai/analysis/runs/qwen3-8b/profile_01.json
```

`FileNotFoundError`는 입력 JSON이 아직 생성되지 않았거나 경로가 잘못됐다는 뜻입니다.
새 window 실행은 이미 `profile`을 포함하므로 위의 별도 생성 절차는 필요하지 않습니다.

## 테스트

```powershell
.venv/Scripts/python.exe -m unittest discover -s ai/analysis/tests -v
# REST API 및 CLI 공통 계약 검증에는 API 개발 의존성도 필요
.venv/Scripts/python.exe -m pip install -r ai/api/requirements-dev.txt
.venv/Scripts/python.exe -m unittest discover -s ai/api/tests -v
```

## Code organization

- `core/`: review/window inference, evidence validation, retries, orchestration.
- `scripts/`: run, resume, evaluate, profile_summary, prepare_profile_input commands.
- `clients/`: Ollama and Chat Completions HTTP adapters.
- `schemas/`: configuration validation, input/output models, taxonomies.
- `data/io.py`: JSONL loading and identity validation; `data/samples/`: sample inputs.
- `configs/`, `prompts/`, `tests/`: model settings, prompt templates, tests.

Use `python -m ai.analysis.scripts.<command>` to run a command.
Public `scripts` imports remain available.
Python imports now use the corresponding folders, such as
`ai.analysis.core.analyzer` and `ai.analysis.schemas.config`.
