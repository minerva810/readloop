# ReadLoop LLM-only analysis

REST API 실행 및 백엔드 연동: [AI API 문서](ai/api/README.md).

같은 사용자의 독후감 7개 또는 독립적인 리뷰 데이터셋을 LLM으로 분석하고, 여러 모델의 성능을 동일한 데이터로 비교합니다.
Ollama 로컬 서버와 Chat Completions 호환 유료 API를 지원합니다. 모델명과 주소는 설정 파일에서 지정합니다.
기본 모델은 Qwen3 8B입니다. 템플릿 설정의 `REPLACE_WITH_*` 값은 실제 모델로 바꿔야 합니다.

## 분석 흐름

```text
동일 사용자 독후감 7개
  + 기존 프로필(선택)
  → LLM 1회 호출
    독후감별 Lv.1~Lv.4 분석·요약 7개 + 세트 취향 집계 + 프로필 생성·갱신
  → 모델별 결과 JSONL 저장
  → 정답과 비교: 품질 + 실패율 + 시간 + 토큰 사용량
```

한 설정의 모델이 7개 본문을 동시에 읽고 분석·집계·프로필을 같은 응답에서 반환합니다.
평점은 `input_policy`에 따라 참고하고, 제목·저자·페이지는 모델 입력에서 제외합니다.
프롬프트 언어와 입력 데이터도 같게 두면 모델 교체에 따른 차이를 비교할 수 있습니다.
window 모드는 기존 플래그와 관계없이 세 결과를 모두 생성합니다. 상세 실행·갱신 방법은 [분석 문서](ai/analysis/README.md)를 참고하세요.

## 구조와 파일

```text
analysis/
├── clients/
│   ├── __init__.py
│   └── json_client.py          # Ollama / Chat Completions 요청·응답 처리
├── configs/
│   ├── ollama.json             # 로컬 모델 설정 템플릿
│   └── api.json                # 유료 API 설정 템플릿
├── scripts/
│   ├── __init__.py            # Imports for numbered modules
│   ├── 01_analysis.py         # Review analysis and orchestration
│   ├── 02_aggregate.py        # Optional preference aggregation
│   ├── 03_metrics.py          # Metric calculations
│   └── 04_evaluate.py         # Model comparison CLI
├── schemas/
│   ├── common.py              # 공통 검증 설정
│   ├── input_schema.py        # 사용자별 7개 묶음, 독서 범위 등 입력 검증
│   ├── output_schema.py       # 개별 결과, 프로필, 평가 정답 형식
│   ├── taxonomy_v1.py         # 사용자 정의 원본 유지
│   └── examples/              # 기존 문서용 예시 원본 유지
├── prompts/
│   ├── simple_ko.txt          # 개별 분석 한국어 지침
│   ├── simple_en.txt          # 개별 분석 영어 지침
│   ├── aggregate_ko.txt       # 프로필 집계 한국어 지침
│   └── aggregate_en.txt       # 프로필 집계 영어 지침
├── data/samples/
│   └── llm_windows.jsonl      # 현재 입력 스키마의 합성 실행 샘플
├── tests/test_analysis.py     # 모델·API 호출 없는 자동 테스트
├── analyzer.py               # 공통 프롬프트, 출력 스키마, 원문 근거 검증
├── config.py                 # 모델별 실험 설정 검증
├── io.py                     # JSONL 읽기, window·기록 ID 확인
├── run.py                    # 단일·다중 모델 실행 CLI
├── requirements.txt
└── README.md
```

서버 호출 코드는 `clients/`에 있습니다.
향후 fine-tuning은 `training/fine_tuning_base.py` 등 별도 파일로 추가하고, 기존 실험 코드는 유지합니다. 학습 코드는 아직  존재하지 않습니다.
다른 프로토콜의 유료 API나 직접 로컬 가중치를 로딩하는 추론은 `clients/`에 별도 어댑터를 추가해야 합니다.

## 입력 규칙

JSONL 한 줄에 하나의 window를 저장합니다.

- 상위 필드: `user_id`, `window_id`, `reviews` 정확히 7개.
- 각 독후감 필수 필드: `review_id`, `title`, `author`, `page_range: {start, end}`, `date`, `rating`, `review`.
- 선택 필드: `book_id`, `user_id`. 독후감에 user_id가 있으면 상위 사용자와 일치해야 합니다.
- 개별 user_id를 생략한 경우 호출자가 7개 기록의 소유자를 보장해야 합니다. 다른 사용자의 기록을 임의로 묶지 않습니다.
- 같은 책을 같은 날 여러 번 읽고 쓴 독후감은 서로 다른 review_id이면 모두 허용합니다. 페이지 구간 중복도 금지하지 않습니다.
- 중복 검사는 기록 ID의 재사용에만 적용합니다. 하나의 입력 파일에서 동일 사용자·동일 review_id를 두 window에 넣지 않습니다.
- 전달된 순서를 유지합니다. 자동 시간 정렬이나 window 구성은 하지 않습니다.
- 모든 모델은 동일하게 앞뒤 공백을 제거한 본문만 받습니다. 본문을 자동 요약하거나 자르지 않습니다.

기존 `schemas/examples/`는 JSON 형식 및 현재 스키마와 맞지 않는 문서용 초안이므로 그대로 보존했습니다.
기존 `data/samples/windows.jsonl`도 현재의 필수 메타데이터가 없으므로 실행에는 새 `llm_windows.jsonl`을 사용하세요.
`amazon_books_50words_500.jsonl`, `amazon_books_100words_500.jsonl`, `book_sample_10.csv`, `data_readme.md`는 원본 그대로 유지했습니다.
사용자 식별 정보 없이 서로 다른 리뷰를 같은 사용자 window로 묶으면 안 됩니다.
합성 샘플은 실행 검증용이며, 모델 성능을 평가할 정답 데이터가 아닙니다.

### 추가된 샘플 데이터 사용

Amazon JSONL의 `text`를 독립적인 리뷰 본문으로 읽는 `--input-format reviews` 모드를 제공합니다.
`review` 필드도 사용할 수 있으며, `review_id`가 없으면 입력 순서에 따라 `row-000001`부터 부여합니다.
ID는 같은 파일 순서에서 동일하며, 결과에는 원본 파일 해시가 기록됩니다.
Amazon의 title은 리뷰 제목이므로 책 제목으로 해석하지 않습니다. rating도 모델 입력이나 sentiment 정답으로 자동 변환하지 않습니다.
이 모드는 사용자 ID를 만들거나 7개씩 임의로 묶지 않으며, `aggregate_profile` 설정과 관계없이 프로필 집계를 끕니다.
단일 리뷰 추론만 수행하므로 리뷰 500개 × 모델 2개이면 총 1,000회의 분석 요청이 발생합니다.
CSV는 도서 메타데이터이며, 독후감 분석 입력으로 자동 변환하지 않습니다.

```powershell
python -m ai.analysis.run --config ai/analysis/configs/ollama.json ai/analysis/configs/api.json --input ai/analysis/data/samples/amazon_books_50words_500.jsonl --input-format reviews --validate-only

# 실제 실행: 먼저 설정 파일의 모델명·주소·API 키 환경변수를 준비하세요.
python -m ai.analysis.run --config ai/analysis/configs/ollama.json ai/analysis/configs/api.json --input ai/analysis/data/samples/amazon_books_50words_500.jsonl --input-format reviews --output-dir ai/analysis/runs/amazon-50words-001
```

영어 리뷰를 영어 지침으로 비교하려면 모든 모델 설정에서 `prompt_language`를 `en`으로 맞추세요.

## 설치 및 검증

Python 3.10 이상에서 저장소 루트를 기준으로 실행합니다. 로컬 Python에는 Pydantic만 필요합니다.
Ollama 서버와 모델 설치는 별도로 준비합니다.

Ollama는 [공식 다운로드 페이지](https://ollama.com/download)에서 운영체제에 맞게 설치한 뒤 실행합니다. 서버가 실행 중이 아니라면 별도 터미널에서 `ollama serve`를 실행합니다. 이후 `ollama pull <모델명>`으로 평가할 Llama 또는 Qwen 모델을 다운로드하고, 같은 모델명을 추론 코드의 `--model`에 지정하세요. `<모델명>`은 실제 사용할 모델 태그로 바꿉니다. 자세한 설치·실행 방법은 [공식 빠른 시작 안내](https://docs.ollama.com/quickstart)를 참고하세요.

```powershell
Set-Location C:\Users\kaebi\lab\readloop
python -m pip install -r ai/analysis/requirements.txt
python -m unittest discover -s ai/analysis/tests -v
python -m ai.analysis.run --config ai/analysis/configs/ollama.json ai/analysis/configs/api.json --input ai/analysis/data/samples/llm_windows.jsonl --validate-only
```

`--validate-only`는 API 키, 서버 연결, 실제 모델 존재 여부를 확인하지 않습니다. 과금 요청이나 모델 다운로드도 하지 않습니다.

## 모델별 설정

설정 파일을 모델 수만큼 복사하고 각 `name`을 고유하게 지정합니다. 파일명은 자유지만 결과 파일은 `<name>.jsonl`로 저장됩니다.

| 설정 | 의미 |
| --- | --- |
| `name` | 실험 식별자. 영문·숫자·하이픈·밑줄 사용, 대소문자만 다른 이름도 중복으로 취급 |
| `llm.provider` | `ollama` 또는 `chat_completions` |
| `llm.endpoint` | 전체 요청 주소. Ollama 예: `http://localhost:11434/api/chat` |
| `llm.model` | 설치된 로컬 모델 태그 또는 API 모델 ID |
| `llm.api_key_env` | 키를 읽을 환경변수 이름. 키 값 자체를 파일에 넣지 않음 |
| `llm.temperature` | 기본 0. 해당 파라미터를 받지 않는 모델은 null로 생략 |
| `llm.max_tokens` | 출력 한도. 모델별 tokenizer가 다르므로 같은 숫자가 같은 글자 수는 아님 |
| `llm.token_limit_field` | API가 요구하는 `max_tokens` 또는 `max_completion_tokens` |
| `llm.timeout_seconds` | 요청 제한 시간 |
| `llm.response_format` | 기본 `prompt`: 공통 스키마 지침 + 로컬 검증. `json_schema`: 서버에도 스키마 전달 |
| `llm.context_length` | Ollama의 `num_ctx`, 선택 사항 |
| `prompt_language` | `ko` 또는 `en` |
| `input_policy` | `review_only` 또는 평점을 참고하는 `review_rating` |
| `aggregate_profile` | 과거 출력 형식 호환용. window는 항상 집계·프로필 생성 |

Ollama 모델 설정은 `json_schema`를 사용합니다. 서버·모델이 해당 기능을 지원해야 합니다.
모든 유료 API가 Chat Completions 프로토콜이나 동일한 생성 옵션을 지원하는 것은 아닙니다.
모델의 컨텍스트 크기, 서버의 입력 잘림 동작, 양자화·하드웨어 조건은 별도로 확인하고 실험 기록에 남기세요.

## 실행

설정 템플릿의 모델명·주소를 교체한 다음 실행합니다. 아래 API 설정은 `READLOOP_LLM_API_KEY` 환경변수를 사용합니다.

```powershell
# 단일 모델
python -m ai.analysis.run --config ai/analysis/configs/ollama.json --input ai/analysis/data/samples/llm_windows.jsonl --output ai/analysis/runs/local-001.jsonl

# 여러 모델 순차 실행. 유료 API 설정을 포함하면 실제 API 요청이 발생합니다.
python -m ai.analysis.run --config ai/analysis/configs/ollama.json ai/analysis/configs/api.json --input ai/analysis/data/samples/llm_windows.jsonl --output-dir ai/analysis/runs/comparison-001
```

모델 간 자원 경쟁을 줄이기 위해 순차 실행합니다. 기존 결과 파일은 덮어쓰지 않습니다.
오류가 발생한 모델·기록도 결과에 남기고 다음 기록·모델을 실행합니다. 오류가 하나라도 있으면 종료 코드는 1입니다.
입력·설정 검증 오류와 파일 저장 오류는 실행을 중단합니다. 자동 재시도나 JSON 응답 보정은 하지 않습니다.

## 결과와 비교

각 결과 줄에는 다음이 저장됩니다.

- `review_results`: 각 독후감의 분석. window 출력 검증 실패 시 7개 모두 오류로 기록합니다.
- `batch_status`, `profile_status`: window 성공은 `ok`, 실패는 `error`. 독립 리뷰 모드는 프로필을 생략합니다.
- `output`: 한 번의 호출로 생성한 7개 분석, `batch_summary`, `profile`.
- `metadata`: 모델·설정, 입력·소스·프롬프트 해시, 실행 시각, Python·패키지 버전.
- `llm_calls`: window 신규 분석은 1개 호출. 응답 모델명, 원시 출력, 종료 사유, 토큰 사용량·시간.

평가 정답 JSONL은 `user_id`, `window_id`, `review_analyses` 7개로 구성합니다. 각 분석에 `review_id`, `sentiment`, `emotions`, `aspects`, `reader_responses`가 필요합니다.
`preference_profile`은 평가 정답에서 생략할 수 있습니다. 정답은 모델 출력을 그대로 복사하지 말고 정의된 기준에 따라 별도로 작성해야 합니다.

독립 리뷰 모드의 정답은 한 줄당 `unit: "review"`, `review_id`, `sentiment`, `emotions`, `aspects`, `reader_responses`를 갖는 JSON 객체입니다.
추론 결과의 review_id와 맞춰 정답을 작성합니다. 이 경우 사용자·window ID와 취향 프로필은 필요하지 않습니다.

```powershell
python -m ai.analysis.scripts.04_evaluate --gold path/to/gold.jsonl --predictions ai/analysis/runs/comparison-001/ollama-model-a.jsonl ai/analysis/runs/comparison-001/api-model-a.jsonl --output ai/analysis/runs/comparison-001/report.json
```

보고서에는 모델별 전체 성공 표본 점수와 **모든 모델이 공통으로 성공한 독후감의 점수**가 함께 나옵니다.

- `paired_review_metrics`: 같은 독후감끼리의 모델 품질 비교에 사용합니다. 공통 성공 표본이 없으면 null입니다.
- `review_failure_rate`: 실패를 제외해서 생길 수 있는 점수 편향을 확인합니다.
- 감성 accuracy·macro-F1, 감정 micro/macro-F1·집합 일치율.
- Aspect의 category+target, category+target+sentiment, 근거까지 포함한 exact-match P/R/F1.
- Reader Response category micro/macro-F1와 category+evidence exact-match P/R/F1.
- `record_failure_rate`: 실행 단위의 실패율. window 모드에서는 7개 묶음, reviews 모드에서는 개별 리뷰를 의미합니다.
- 집계 실패 수, 호출 수, 실행 단위 평균·전체 시간(`mean_record_seconds`, `total_record_seconds`), 알려진 토큰 사용량과 사용량 누락 호출 수.

Macro-F1은 해당 taxonomy의 모든 클래스를 포함하고 분모가 0인 지표는 0입니다. Aspect·근거는 문자열 정확 일치이며 의미 유사도 평가는 아닙니다.
취향 프로필의 의미적 품질은 자동 점수화하지 않습니다. 필요하면 별도 사람 평가를 수행합니다.
서로 다른 입력 파일 해시는 비교를 거부합니다. 프롬프트·코드·생성 옵션이 다른 경우 `condition_differences`에 표시하므로 모델만의 효과로 해석하지 마세요.
새 실행 결과 형식은 version 2이며 과거 혼합 baseline 결과 파일과 직접 비교하지 않습니다.
시간은 서버 로딩·대기·네트워크를 포함할 수 있습니다. 여러 번 실행하고 실행 순서를 바꿔 측정하세요.
토큰 수는 과금액이 아닙니다. provider별 캐시·추론 토큰·가격 정책을 반영해야 실제 비용을 계산할 수 있습니다.

## 분석 기준

- Sentiment는 책에 대한 평가입니다. 슬픔(Sadness)과 부정 평가(negative)는 독립적입니다.
- Emotion은 독자의 감정입니다. 등장인물의 감정을 독자에게 자동 부여하지 않습니다.
- Aspect와 Reader Response의 근거는 원문에 있는 연속된 구절이어야 합니다. 원문에 있다는 사실만으로 해석이 옳다고 보장되지는 않습니다.
- `preferred_aspects`와 `disliked_aspects`는 작품 요소나 독서 경험에 대한 선호 근거가 필요합니다. Aspect sentiment를 기계적으로 변환하지 않습니다.
- `batch_summary`는 이번 7개 기록의 경향입니다. `profile`은 입력의 `existing_profile`을 통합해 생성·갱신합니다.

Ollama 요청 형식 참고: https://docs.ollama.com/api/chat

## Numbered scripts

01_analysis -> 02_aggregate (optional) -> 03_metrics -> 04_evaluate follows the processing stages.
01-03 provide callable functions/classes, not independent command-line programs.
Run analysis with `python -m ai.analysis.run ...` and evaluation with `python -m ai.analysis.scripts.04_evaluate ...`.
`scripts/__init__.py` provides stable imports for the numbered modules.
