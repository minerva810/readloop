# RunYourAI 전용 실행 안내

RunYourAI API Router 키 하나로 라우터가 지원하는 모델을 호출합니다. 기존 `openai.json`·Ollama 모델 설정은 수정하지 않습니다. 전용 설정은 `configs/runyourai.json`입니다. OpenAI SDK 추가 설치 없이 기존 HTTP 클라이언트로 호출합니다.

## 연결 설정

사용자가 제공한 RunYourAI 콘솔의 Python 호출 예시에 맞춘 설정입니다.

| 항목 | 값 |
|---|---|
| API Router | https://console.runyour.ai/agent/api-router |
| base URL | `https://api.runyour.ai/v1` |
| 실제 POST endpoint | `https://api.runyour.ai/v1/chat/completions` |
| 인증 환경 변수 | `RUNYOUR_API_KEY` |
| 인증 헤더 | `Authorization: Bearer <키>` |
| 기본 모델 | `openai/gpt-6-sol` |
| 클라이언트 provider | `chat_completions` |

모델 ID는 RunYourAI 콘솔에 표시된 정확한 값을 사용합니다. OpenAI 직접 호출의 모델명과 달리 `openai/` 같은 접두사가 포함될 수 있습니다. Claude·Gemini 모델의 정확한 ID·접두사와 계정 접근 권한은 콘솔에서 확인하세요.

키는 환경 변수로만 설정합니다. 설정 파일·결과 파일에 키 값을 기록하지 않습니다.

## CMD: 모델별 예측

프로젝트 루트에서 실행합니다.

```cmd
cd /d C:\Users\kaebi\lab\readloop
call .venv\Scripts\activate.bat
set "RUNYOUR_API_KEY=실제_RunYourAI_키"

python -m ai.analysis.scripts.run ^
  --input ai/analysis/data/test/input.jsonl ^
  --config ai/analysis/configs/runyourai.json ^
  --model openai/gpt-6-sol ^
  --output ai/analysis/runs/runyourai/gpt-6-sol.jsonl
```

다른 모델은 같은 키·설정 파일을 유지하고 `--model`과 출력 파일명만 바꿉니다. 아래 `%ROUTER_MODEL_ID%`에는 콘솔의 실제 모델 ID를 설정합니다.

```cmd
set "ROUTER_MODEL_ID=콘솔에서_복사한_모델_ID"
python -m ai.analysis.scripts.run ^
  --input ai/analysis/data/test/input.jsonl ^
  --config ai/analysis/configs/runyourai.json ^
  --model "%ROUTER_MODEL_ID%" ^
  --output ai/analysis/runs/runyourai/another-model.jsonl
```

`--model`은 `--config` 하나일 때 사용합니다. `--output` 파일은 새 파일이어야 합니다. `--output-dir`은 설정의 name인 `runyourai.jsonl`로 저장하므로 모델별 실행에는 명시적 `--output`을 권장합니다.

API를 호출하지 않는 입력·설정 검증:

```cmd
python -m ai.analysis.scripts.run --input ai/analysis/data/test/input.jsonl --config ai/analysis/configs/runyourai.json --model openai/gpt-6-sol --validate-only
```

이는 42개 입력과 설정만 검증합니다. 키·실제 모델 제공 여부·라우터 연결 성공을 확인하는 명령은 아닙니다.

## 평가

Evidence 필드는 추출·평가하지 않습니다. 입력과 ID·분류 필드가 일치하는 Gold를 사용합니다.

```cmd
python -m ai.analysis.evaluation.evaluate ^
  --input ai/analysis/data/test/input.jsonl ^
  --gold ai/analysis/data/test/gold.jsonl ^
  --predictions ai/analysis/runs/runyourai/gpt-6-sol.jsonl ^
  --model openai/gpt-6-sol ^
  --output docs/analysis/evaluation/reports/runyourai_gpt6sol
```

`metrics.json`, `review_errors.csv`, `summary.md`가 생성됩니다. 별도 `--no-evidence` 옵션은 필요 없습니다.

## REST API 서버

```cmd
set "RUNYOUR_API_KEY=실제_RunYourAI_키"
set "READLOOP_CONFIG=ai/analysis/configs/runyourai.json"
.venv\Scripts\python.exe -m uvicorn ai.api.app:app --host 0.0.0.0 --port 8000 --workers 1
```

단건 `/v1/reviews/analyze`와 7개 윈도우 `/v1/profiles/generate` 모두 이 라우터를 사용합니다. 요청·응답 구조는 기존 API와 같고 Evidence는 없습니다. metadata의 provider는 전송 규약인 `chat_completions`, model은 선택한 라우터 ID입니다.

서버에서 모델을 바꾸려면 RunYourAI 전용 설정의 `llm.model`을 변경하고 재시작합니다. 서버의 uvicorn 명령에는 예측 CLI의 `--model` 옵션을 붙이지 않습니다. Ollama 설정이나 `openai.json`은 변경하지 않습니다.

## 출력 형식·모델별 호환성

전용 설정은 모든 모델과 동일하게 `response_format: json_schema`를 사용합니다. 라우터에 `response_format.type=json_schema`, `strict=true`와 JSON Schema를 전달합니다. 응답의 로컬 Pydantic 검증과 Enum·필수 필드·ID 검증도 유지합니다. 라우터와 선택 모델의 Structured Outputs 지원이 필요하며 지원하지 않으면 오류로 처리합니다. 프롬프트 출력 모드로 자동 전환하지 않습니다.

`temperature`는 생략하고 출력 제한은 `max_tokens: 8192`, 호출별 timeout은 150초이며 검증 오류·timeout·연결 오류에 최대 1회 재시도합니다. 재시도 포함 전체 요청은 약 300초와 처리 오버헤드가 걸릴 수 있습니다. 실제 모델이 다른 토큰 파라미터를 요구하면 이 전용 설정의 `token_limit_field`를 `max_completion_tokens`로 바꿉니다. `response_format`은 `json_schema`로 유지합니다.

응답은 Chat Completions 형식의 `choices[0].message.content`에 JSON 문자열을 담고 `finish_reason`이 `stop`이어야 합니다. Markdown 코드 블록, JSON 밖의 설명, 잘린 출력, 거부 응답은 정상 분석으로 처리하지 않습니다. 모델이 반환한 token usage와 response model을 실행 로그에 남깁니다.

필요할 경우 endpoint를 환경 변수로 바꾸는 기능도 지원합니다. 전용 설정에 `"endpoint_env": "RUNYOURAI_CHAT_COMPLETIONS_URL"`을 추가하고 해당 변수에 완전한 POST URL을 설정합니다. 이 옵션이 있으면 변수가 비어 있을 때 오류로 종료하며 다른 서버로 자동 대체하지 않습니다. 기본 설정은 이 옵션 없이 위 확정 endpoint를 사용합니다.

## 검증 범위

```cmd
python -m unittest ai.analysis.tests.test_runyourai ai.analysis.tests.test_openai ai.api.tests.test_api -v
```

모의 HTTP 응답으로 인증 헤더, endpoint, 모델 교체, JSON 검증, 단건·윈도우 API를 검증합니다. Claude·Gemini 테스트 ID는 코드의 라우팅 동작 확인용이며 실제 제공 모델 목록을 의미하지 않습니다. 실제 키로 유료 추론은 실행하지 않았으므로 계정 권한·모델별 파라미터 지원은 실제 실행 시 확인해야 합니다.
