# 표준화 조건에서의 6개 모델 비교

이 문서는 현재 각 모델 폴더의 `metrics.json`, `review_errors.csv`, `summary.md`와 provenance가 가리키는 원본 실행 로그를 기준으로 작성했다. 기존 보고서 수치를 그대로 비교했으며 추론·재채점은 하지 않았다. 이전 120초 실행의 Llama 전체 실패·Qwen 7개 실패 결과와 구분한다. 현재 보고서는 모든 모델이 42개 유효 출력이다.

## 비교 조건과 검증

모든 모델의 입력·Gold SHA256과 프롬프트 파일 SHA256이 같다. 각 원본 실행 파일의 SHA256도 보고서 기록과 일치한다. 리뷰 오류 CSV는 모델마다 42행이며 JSONL 파싱 오류는 없다. 재사용된 윈도우는 모두 0개다.

| 항목 | 공통 조건 |
|---|---|
| 평가 데이터 | 42개 리뷰, 7개 × 6개 윈도우, 사용자 5명 |
| Gold support | Sentiment: positive 26, neutral 4, negative 3, mixed 9 |
| 다중 라벨 support | Emotion 55, Reader Response 38, Aspect 64 |
| Taxonomy·입력 | v2, 한국어, 독후감 본문 + 별점 |
| 최대 출력 | 8192토큰 |
| 호출별 timeout | 150초 |
| 최대 재시도 | 1회, 최초 포함 최대 2회 |
| 출력 | JSON Schema 강제, 로컬 스키마·Enum 검증 |
| Temperature | 미지정, 제공자 기본값 |
| Evidence | 추출·평가 제외 |

Llama·Qwen·Gemma는 로컬 Ollama의 컨텍스트 16384를 사용했다. GPT 두 모델은 RunYourAI Chat Completions를 사용했다. 따라서 요청 조건을 맞췄지만 하드웨어, 제공자별 기본 Temperature, 토큰화 방식, 실제 모델 컨텍스트 한도까지 동일한 통제 실험은 아니다. 비용 정보와 반복 실행 분산은 기록돼 있지 않다.

## 현재 config

현재 실행 설정은 `ai/analysis/configs/`에 있으며 아래 값은 이번 비교 보고서 metadata의 설정과 일치한다. `schemas/config.py`는 설정 구조·검증·생략 시 기본값을 정의하고, 실제 실행은 선택한 JSON 설정과 CLI·지원 환경 변수의 덮어쓰기를 따른다.

| 공통 설정 키 | 현재 값 | 의미 |
|---|---|---|
| `llm.timeout_seconds` | `150` | 호출당 150초 |
| `llm.max_tokens` | `8192` | 최대 출력 토큰 예산 |
| `llm.temperature` | `null` | 요청에서 생략, 제공자 기본값 사용 |
| `llm.response_format` | `json_schema` | JSON Schema 강제, 응답의 로컬 검증도 수행 |
| `max_retries` | `1` | 최초 호출 포함 최대 2회 |
| `version` | `2` | Taxonomy v2 |
| `prompt_language` | `ko` | 한국어 프롬프트 |
| `input_policy` | `review_rating` | 독후감 본문과 별점 사용 |
| `batch_analysis` | `true` | 7개 리뷰 단위 분석 |
| `aggregate_profile` | `false` | 별도 누적 집계 경로 비활성화. window 응답의 batch_summary·profile 생성은 유지 |

OpenAI 직접 호출용 `configs/openai.json`도 공통 조건은 같지만 endpoint는 OpenAI, 키 환경 변수는 `OPENAI_API_KEY`, 출력 토큰 파라미터는 `max_completion_tokens`다. 이번 GPT 두 모델 결과는 직접 호출 설정이 아니라 RunYourAI 실행 결과다.

| 제공자별 설정 | Ollama (Llama·Qwen·Gemma) | RunYourAI (이번 GPT 두 모델) |
|---|---|---|
| `llm.provider` | `ollama` | `chat_completions` |
| `llm.endpoint` | `http://localhost:11434/api/chat` | `https://api.runyour.ai/v1/chat/completions` |
| `llm.api_key_env` | 불필요 | `RUNYOUR_API_KEY` |
| `llm.context_length` | `16384` | 미지정, 제공자 한도 사용 |
| 출력 토큰 전달 | `options.num_predict=8192` | `max_tokens=8192` |
| 스키마 전달 | `format`에 JSON Schema | `response_format.type=json_schema`, `strict=true` |

재시도는 검증 오류·timeout·연결 오류에 적용하며 윈도우 전체를 다시 생성한다. HTTP 오류는 자동 재시도하지 않는다. 호출당 150초이므로 재시도 포함 전체 대기 시간은 약 300초와 처리 오버헤드가 될 수 있다. API 서버에서는 `READLOOP_LLM_TIMEOUT_SECONDS` 환경 변수가 설정되면 timeout을 덮어쓴다. Evidence는 모든 모델에서 출력·평가하지 않는다.

## 전체 결과

분류 점수와 유효율은 %, 시간은 초다. 평균 시간은 재시도에 걸린 시간도 포함한 윈도우당 시간이다.

| 지표 | Llama 3.1 8B | Qwen3 8B | Gemma3 12B | Gemma4 E4B | GPT-6 Luna | GPT-6 Sol |
|---|---:|---:|---:|---:|---:|---:|
| 유효 리뷰 / 42 | 42 | 42 | 42 | 42 | 42 | 42 |
| Sentiment Accuracy | 57.14 | 64.29 | 69.05 | 57.14 | 83.33 | **85.71** |
| Sentiment Macro-F1 | 35.96 | 45.63 | 47.43 | 45.83 | 63.84 | **66.11** |
| Emotion Micro-F1 | 46.03 | 53.54 | 57.14 | 68.75 | 78.74 | **81.89** |
| Emotion Macro-F1 | 38.63 | 43.92 | 51.65 | 68.66 | 84.60 | **85.82** |
| Aspect F1 (Target + Category) | 3.39 | 1.67 | 1.55 | 2.48 | 0.00 | 0.00 |
| Aspect Sentiment Accuracy | 0.00 (0/2) | 0.00 (0/1) | 0.00 (0/2) | 0.00 (0/2) | N/A (0/0) | N/A (0/0) |
| Reader Response Micro-F1 | 41.38 | 44.44 | 44.07 | 58.49 | **79.52** | 77.27 |
| Reader Response Macro-F1 | 24.41 | 41.78 | 44.70 | 61.32 | 78.86 | **82.13** |
| Valid Output Rate | 100.00 | 100.00 | 100.00 | 100.00 | 100.00 | 100.00 |
| 최초 시도 성공 윈도우 / 6 | 6 | 6 | 5 | 6 | 6 | 6 |
| 실제 모델 호출 수 | 6 | 6 | 7 | 6 | 6 | 6 |
| 6개 윈도우 총시간 | 306.94 | 622.84 | 1022.37 | 241.19 | 273.85 | **143.26** |
| 평균 시간 (초/7개) | 51.16 | 103.81 | 170.39 | 40.20 | 45.64 | **23.88** |

모델별로 저장된 model 표시값이 달라도 실제 모델은 실행 metadata의 `llm.model`로 확인했다. 각각 `llama3.1:8b`, `qwen3:8b`, `gemma3:12b`, `gemma4:e4b`, `openai/gpt-6-luna`, `openai/gpt-6-sol`이다.

## Sentiment: Sol 우세, neutral은 공통 약점

정답 수는 Sol 36/42, Luna 35/42, Gemma3 29/42, Qwen 27/42, Llama·Gemma4 각각 24/42다. Sol과 Luna의 차이는 1개 리뷰이므로 이 한 번의 평가만으로 일반적 우위를 단정하지 않는다.

| 클래스별 정답 수 | Gold 수 | Llama | Qwen | Gemma3 | Gemma4 | Luna | Sol |
|---|---:|---:|---:|---:|---:|---:|---:|
| positive | 26 | 20 | 20 | 23 | 16 | 26 | 26 |
| neutral | 4 | 1 | 0 | 0 | 0 | 0 | 0 |
| negative | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| mixed | 9 | 0 | 4 | 3 | 5 | 6 | 7 |

모두 positive로 예측하는 기준선 Accuracy는 61.90%다. Llama·Gemma4의 Accuracy는 이 기준선보다 낮다. 클래스 불균형 때문에 Accuracy만으로 모델을 고르면 안 되며 Macro-F1을 함께 확인해야 한다.

모든 모델이 negative 3개를 맞혔지만 negative FP는 Llama 7, Qwen 4, Gemma3 5, Gemma4 2, GPT 두 모델 각각 1이다. negative recall 100%만으로 분류가 정확하다고 볼 수 없다. Llama는 mixed 정답이 없고, Gemma4는 mixed를 15개 예측해 그중 5개만 맞혔다. neutral은 Llama 1개 외에는 모두 놓쳤다. GPT 두 모델 역시 neutral과 mixed의 경계 검토가 필요하다.

## Emotion: Sol 최고, 로컬에서는 Gemma4

| Emotion 건수 | Llama | Qwen | Gemma3 | Gemma4 | Luna | Sol |
|---|---:|---:|---:|---:|---:|---:|
| TP | 29 | 34 | 28 | 44 | 50 | 52 |
| FP | 42 | 38 | 15 | 29 | 22 | 20 |
| FN | 26 | 21 | 27 | 11 | 5 | 3 |

Sol은 TP가 가장 많고 FN이 가장 적어 Micro-F1 81.89%, Macro-F1 85.82%로 가장 높다. Luna도 각각 78.74%, 84.60%로 근접한다. 로컬 모델에서는 Gemma4가 Micro-F1 68.75%로 가장 높다.

Gemma3는 FP 15개로 전체에서 가장 적지만 FN이 27개라 감정을 적게 추출하는 경향이 있다. Precision 65.12%, Recall 50.91%다. Llama는 Joy FP 11개, Interest FP 16개 등 과잉 추출과 누락이 함께 발생한다. Qwen은 Fear_Anxiety 4개를 모두 놓쳤다. Interest는 GPT를 포함한 여러 모델에서 FP가 많으며, 관심·흥미를 넓게 추정하는지 원문별 검토가 필요하다.

## Reader Response: Luna는 Micro-F1, Sol은 Macro-F1 우세

| Reader Response 건수 | Llama | Qwen | Gemma3 | Gemma4 | Luna | Sol |
|---|---:|---:|---:|---:|---:|---:|
| TP | 18 | 22 | 13 | 31 | 33 | 34 |
| FP | 31 | 39 | 8 | 37 | 12 | 16 |
| FN | 20 | 16 | 25 | 7 | 5 | 4 |

Luna는 Sol보다 TP가 1개 적지만 FP가 4개 적어 Micro-F1이 79.52%로 높다. Sol은 SELF_REFLECTION F1 83.33%, APPLICATION_INTENTION F1 100% 등에서 높아 Macro-F1은 82.13%로 Luna의 78.86%보다 높다. Micro-F1은 전체 라벨 건수, Macro-F1은 각 클래스를 같은 비중으로 평균하므로 순위가 다를 수 있다.

로컬에서는 Gemma4가 Micro-F1 58.49%, Macro-F1 61.32%로 가장 높지만 FP가 37개다. 특히 SELF_REFLECTION은 TP 5개에 FP 17개로 과잉 추출된다. Qwen도 같은 라벨에서 TP 4개·FP 20개다. 반면 Gemma3는 FP가 8개로 적지만 FN 25개이며 COGNITIVE_RESPONSE 15개 중 4개만 맞혔다. Llama는 QUESTION_CONFUSION과 APPLICATION_INTENTION을 모두 놓쳤다.

## Aspect: 현재 점수로 모델 이해력 순위를 판단하기 어렵다

| 모델 | Gold Aspect | 예측 Aspect | Target 매칭 쌍 | Target + Category TP |
|---|---:|---:|---:|---:|
| Llama | 64 | 54 | 2 | 2 |
| Qwen | 64 | 56 | 1 | 1 |
| Gemma3 | 64 | 65 | 2 | 1 |
| Gemma4 | 64 | 97 | 2 | 2 |
| Luna | 64 | 94 | 0 | 0 |
| Sol | 64 | 102 | 0 | 0 |

모든 평가의 provenance에 검수 Target 매칭 파일이 없다. 현재 F1은 Category만 비교하는 점수가 아니라 Target 문자열의 정확 일치와 Category 일치를 함께 요구한다. Target 매칭이 0~2쌍뿐이라 Aspect Sentiment도 0~2쌍의 결과이거나 N/A다.

첫 리뷰의 Gold는 `싱클레어의 내면 탐색`이다. Llama는 `싱클레어의 내면 발견`, Qwen은 `자신의 내면을 찾아가는 과정`, GPT 두 모델은 `싱클레어가 자신의 내면을 찾아가는 과정`으로 출력했다. 표현이 유사해도 정확 일치에서는 매칭되지 않는다. Gemma3는 `싱클레어`, Gemma4는 `싱클레어`와 `내면 탐색`으로 나눠 추출해 대상의 단위도 다르다.

따라서 GPT의 Aspect 0%를 대상 유형 분류 능력 0점으로 해석하거나, Llama 3.39%를 가장 높은 Aspect 이해력으로 해석해서는 안 된다. 같은 검수 Target 매칭 기준을 모든 모델에 적용한 재평가가 우선이다. 별도로 Category만 평가하려면 중복·리뷰별 다중 대상 처리 기준부터 정의해야 하며, 이 문서에서는 기존 채점을 변경하지 않았다.

## 출력 안정성과 시간

최종 유효율은 전부 100%지만 Gemma3는 첫 시도 성공률이 5/6이다. U0002/W0001에서 timeout 후 한 번 재시도하여 성공했고 해당 윈도우 총시간은 약 300.14초다. 다른 모델은 6개 윈도우 모두 첫 시도에 성공했다. JSON Schema 강제는 구조 준수를 돕지만 분류 정확도 자체를 보장하지 않는다.

이번 실행에서 Sol이 평균 23.88초로 가장 빠르며 Luna 45.64초보다 약 47.7% 짧다. 로컬에서는 Gemma4 40.20초, Llama 51.16초, Qwen 103.81초, Gemma3 170.39초 순이다. Gemma3 평균에는 실패한 최초 호출 시간도 포함돼 있으므로 성공 호출 1회의 생성 속도와 구분한다. API 네트워크·라우팅·서버 부하와 로컬 하드웨어 차이가 있어 모델 자체의 속도만 측정한 값은 아니다.

이전에 확인한 Llama 전부 실패 및 Qwen 7개 실패는 현재 보고서의 결과가 아니다. 현재 여섯 모델의 원본 실행 파일·해시를 다시 확인했으며, 이번 문서에는 최신 저장 보고서만 반영했다. 과거 대비 개선을 JSON Schema나 timeout 하나의 효과로 단정하지는 않는다. 설정 변경과 실행 변동이 함께 존재한다.

## 모델별 판단과 다음 단계

- **GPT-6 Sol:** 이번 실행에서 Sentiment·Emotion과 Reader Response Macro-F1이 가장 높고 시간도 가장 짧다. Reader Response의 과잉 인지 반응 추출과 neutral 미분류는 보완 대상이다.
- **GPT-6 Luna:** Reader Response Micro-F1이 최고이며 Sol보다 FP가 적다. Sentiment·Emotion도 높은 수준이지만 이번 실행 시간은 Sol보다 길다.
- **Gemma4 E4B:** 로컬 모델 중 Emotion·Reader Response와 속도의 균형이 가장 좋다. Sentiment Accuracy 57.14%와 자기성찰 반응의 과잉 추출이 약점이다.
- **Gemma3 12B:** 로컬 Sentiment Accuracy가 가장 높고 불필요한 다중 라벨 추출은 적다. 누락이 많고 timeout 재시도와 긴 대기 시간이 부담이다.
- **Qwen3 8B:** Llama보다 Sentiment·Emotion·Reader Response 주요 지표가 높지만 처리 시간도 길다. 자기성찰 과잉 추출과 Fear_Anxiety 누락이 눈에 띈다.
- **Llama 3.1 8B:** 유효 출력은 안정적으로 얻었지만 mixed 미분류, 감정 과잉 추출, 반응 라벨 누락으로 분류 품질 개선이 필요하다.

우선 Target 검수 매칭 기준을 보완하고 neutral·mixed 경계와 SELF_REFLECTION 과잉 추출을 원문별로 검토한다. 최종 모델 선택에는 반복 실행, 데이터 확대, 실제 운영 환경의 시간·비용 측정이 추가로 필요하다. 42개 단일 실행 결과의 작은 점수 차이를 일반적인 모델 우위로 확대하지 않는다.

## 원본 보고서

- [Llama 지표](../../../../../ai/analysis/evaluation/reports/standardization/llama/metrics.json) · [오류](../../../../../ai/analysis/evaluation/reports/standardization/llama/review_errors.csv) · [정성 검토](llama/summary.md)
- [Qwen 지표](../../../../../ai/analysis/evaluation/reports/standardization/qwen/metrics.json) · [오류](../../../../../ai/analysis/evaluation/reports/standardization/qwen/review_errors.csv) · [정성 검토](qwen/summary.md)
- [Gemma3 지표](../../../../../ai/analysis/evaluation/reports/standardization/gemma3/metrics.json) · [오류](../../../../../ai/analysis/evaluation/reports/standardization/gemma3/review_errors.csv) · [정성 검토](gemma3/summary.md)
- [Gemma4 지표](../../../../../ai/analysis/evaluation/reports/standardization/gemma4/metrics.json) · [오류](../../../../../ai/analysis/evaluation/reports/standardization/gemma4/review_errors.csv) · [정성 검토](gemma4/summary.md)
- [Luna 지표](../../../../../ai/analysis/evaluation/reports/standardization/gpt6-luna/metrics.json) · [오류](../../../../../ai/analysis/evaluation/reports/standardization/gpt6-luna/review_errors.csv) · [정성 검토](gpt6-luna/summary.md)
- [Sol 지표](../../../../../ai/analysis/evaluation/reports/standardization/gpt6-sol/metrics.json) · [오류](../../../../../ai/analysis/evaluation/reports/standardization/gpt6-sol/review_errors.csv) · [정성 검토](gpt6-sol/summary.md)
