# Evidence 제외 모델 비교

현재 `*_no_evidence/`의 metrics.json, review_errors.csv, summary.md와 metrics에 기록된 원본 실행 로그를 기준으로 정리했다. 새 추론이나 재채점 없이 저장된 평가 수치를 비교한다.

## 비교 조건

- 모든 모델은 동일한 입력·Gold SHA256, 프롬프트 파일 SHA256을 사용했다.
- 데이터는 42개 리뷰, 6개 윈도우, 5명이다. Gold의 Sentiment support는 positive 26, neutral 4, negative 3, mixed 9다. Emotion 라벨 support 합계는 55, Reader Response는 38, Aspect는 64다.
- Taxonomy v2, 한국어 프롬프트, review_rating 입력 정책, 윈도우당 1회 호출이다. 원본 실행 로그의 윈도우 재사용은 모두 0건이다.
- Target 검수 매칭 파일은 provenance에 없다. 이번 Aspect 점수는 정확 일치 기준으로 해석한다.
- 로컬 모델은 Ollama, temperature 0, 출력 4,096토큰, 컨텍스트 8,192토큰, timeout 120초다. GPT-6 Luna는 원격 Chat Completions, temperature 미지정, 최대 completion 8,192토큰, timeout 120초다. 동일한 하드웨어·출력 예산의 통제 실험은 아니다. 비용 자료는 없다.
- GPT-6 Sol은 RunYourAI의 `openai/gpt-6-sol`로 호출했다. temperature 미지정, `max_tokens=8192`, timeout 300초, `response_format=prompt`다. Luna의 서버 측 JSON Schema 설정과 달리 Sol은 프롬프트로 JSON을 요청하고 로컬에서 검증했다. 모델 차이와 라우터·출력 제약 차이가 함께 반영된 결과다.

## 전체 지표

분류 지표·유효율은 %, 시간은 초다. 0은 보고서의 실제 점수이며 N/A는 분모가 0이다.

| 지표 | Llama 3.1 8B | Qwen3 8B | Gemma3 12B | Gemma4 E4B | GPT-6 Luna | GPT-6 Sol |
|---|---:|---:|---:|---:|---:|---:|
| 유효 리뷰 / 42 | 42 | 42 | 0 | 0 | 42 | 35 |
| Sentiment Accuracy | 59.52 | 69.05 | 0.00 | 0.00 | 83.33 | 69.05 |
| Sentiment Macro-F1 | 30.36 | 47.92 | 0.00 | 0.00 | 63.84 | 47.20 |
| Emotion Micro-F1 | 62.61 | 55.88 | 0.00 | 0.00 | 77.42 | 73.33 |
| Emotion Macro-F1 | 55.87 | 49.61 | 0.00 | 0.00 | 80.91 | 68.78 |
| Aspect Category F1 (Target + Category) | 3.51 | 3.17 | 0.00 | 0.00 | 1.20 | 0.00 |
| Aspect Sentiment Accuracy | 33.33 (1/3) | 0.00 (0/2) | N/A | N/A | 100.00 (1/1) | N/A |
| Reader Response Micro-F1 | 39.51 | 46.60 | 0.00 | 0.00 | 75.29 | 60.53 |
| Reader Response Macro-F1 | 20.64 | 41.36 | 0.00 | 0.00 | 77.30 | 50.34 |
| Valid Output Rate | 100.00 | 100.00 | 0.00 | 0.00 | 100.00 | 83.33 |
| 6개 배치 총시간 | 212.24 | 315.13 | 732.43 | 192.62 | 244.47 | 130.49 |
| 평균 배치 시간 (초/7개) | 35.37 | 52.52 | 122.07 | 32.10 | 40.75 | 21.75 |

Gemma3·4의 시간은 성공 결과를 만드는 데 걸린 시간이 아니라 실패할 때까지의 시간이다. 분류 점수 0은 현재 설정에서 유효 결과를 얻지 못해 전체 Gold를 FN·Sentiment 오답으로 처리한 결과다. 성공 출력의 분석 능력은 측정되지 않았다.

## 분류 품질 해석

GPT-6 Luna는 Sentiment, Emotion, Reader Response의 모든 주요 지표에서 가장 높다. Sentiment 정답 수는 Luna 35/42, Sol·Qwen 각각 29/42, Llama 25/42다. Sol의 실패 리뷰 7개도 전체 42개에 포함한 수치다. neutral 4개는 유효 출력이 있는 네 모델 모두 정답이 0개다. positive가 26/42인 데이터이므로 Accuracy와 Macro-F1을 함께 해석해야 한다. 모두 positive라고 예측하는 기준선 Accuracy는 61.90%이며, Llama의 59.52%는 이 기준선보다 낮다.

mixed 9개 중 GPT-6 Luna는 6개, Qwen은 3개, Llama는 0개를 맞혔다. negative 3개는 세 모델 모두 맞혔지만 Llama는 negative FP가 8개, Qwen은 3개, GPT-6 Luna는 1개다.

Sol은 mixed 4/9, negative 1/3을 맞혔다. 실패한 U0005 윈도우의 Gold에는 negative 2개가 있어, Sol의 negative 미정답 2개는 모두 출력 실패에 따른 것이다. 이를 negative 분류 판단 오류 2건으로 해석해서는 안 된다.

Llama와 Qwen의 비교는 평가 대상에 따라 다르다. Qwen은 Sentiment와 Reader Response가 높고, Llama는 Emotion이 높으며 더 빠르다. Qwen의 평균 배치 시간은 Llama보다 약 48.5% 길다.

| 다중 라벨 원시 건수 (TP / FP / FN) | Llama | Qwen | GPT-6 Luna | GPT-6 Sol |
|---|---:|---:|---:|---:|
| Emotion | 36 / 24 / 19 | 38 / 43 / 17 | 48 / 21 / 7 | 44 / 21 / 11 |
| Reader Response | 16 / 27 / 22 | 24 / 41 / 14 | 32 / 15 / 6 | 23 / 15 / 15 |

Qwen은 Llama보다 라벨을 더 많이 찾지만 FP도 많다. Emotion에서 TP는 2개 늘고 FP는 19개 늘어 Micro-F1이 낮아졌다. Reader Response에서는 TP가 8개 늘고 FN이 8개 줄어 Llama보다 점수가 높지만, FP 41개로 과잉 추출도 남아 있다. GPT-6 Luna는 두 영역에서 TP가 가장 많고 FN이 가장 적다. 최소 FP는 Sol과 동률이다.

Sol은 실패 7개를 포함해도 Emotion·Reader Response Micro/Macro-F1이 Llama·Qwen보다 높다. Luna와 비교하면 Emotion은 FP가 같은 21개이나 TP가 4개 적고, Reader Response는 FP가 같은 15개이나 TP가 9개 적다. 현재 집계에는 실행 실패에 따른 FN도 포함되므로 순수 분류 품질 차이와 구분해야 한다.

라벨별로 Llama·Qwen은 Fear_Anxiety F1이 모두 0이다. Llama는 Reader Response의 AGREEMENT, QUESTION_CONFUSION, APPLICATION_INTENTION F1도 0이다. GPT-6 Luna는 모든 Emotion·Reader Response 라벨에서 F1이 0보다 크지만, support가 작은 라벨의 점수는 일반화에 주의해야 한다.

## Aspect 지표의 해석 한계

Gold Aspect는 64개다. 예측 수와 일치 수는 다음과 같다.

| 모델 | 예측 Aspect 수 | Target 매칭 쌍 | Target + Category TP |
|---|---:|---:|---:|
| Llama | 50 | 3 | 2 |
| Qwen | 62 | 2 | 2 |
| GPT-6 Luna | 102 | 1 | 1 |
| GPT-6 Sol | 81 | 0 | 0 |

이번 Aspect F1은 Category만 분류한 점수가 아니다. 자유롭게 생성된 Target 문자열이 Gold와 먼저 매칭되어야 한다. Target 표현이 다르면 Category가 같아도 FP·FN이다.

실제 첫 리뷰에서 Gold Target은 `싱클레어의 내면 탐색`인데 GPT-6 Luna는 `싱클레어가 자신의 내면을 찾아가는 과정`, Qwen은 `내면 탐색 과정`, Llama는 `SINGLEERA`를 출력했다. 앞의 두 예측은 같은 주제를 가리킬 가능성이 있어도 현재 정확 일치에서는 매칭되지 않는다. 이것만으로 전체 Aspect 오류가 표현 차이라고 단정할 수는 없다. 인물 자체와 인물의 성장 과정처럼 추출 단위가 다른 경우도 사람이 검토해야 한다.

따라서 3.51% 대 1.20%만으로 Llama가 GPT-6 Luna보다 Aspect 이해력이 높다고 결론내리기 어렵다. GPT-6 Luna의 Aspect Sentiment 100% 역시 단 1쌍(1/1)이라 신뢰할 만한 우위 근거가 아니다. 동일한 검수 Target 매칭 파일을 마련하거나 Target 표준화 기준을 정의한 뒤 다시 비교하는 것이 우선이다. 이 문서에서는 기존 점수를 임의로 보정하지 않았다.

Sol 역시 첫 리뷰에서 `싱클레어가 자신의 내면을 찾아가는 과정`을 출력했지만 Gold의 `싱클레어의 내면 탐색`과 정확 일치하지 않는다. 전체 Target 매칭 0쌍으로 Aspect F1은 0%, Aspect Sentiment는 N/A다. 이 결과도 Category 이해력 자체의 0점을 뜻하지 않는다.

## GPT-6 Sol 출력 실패와 시간

Sol은 6개 중 5개 윈도우가 성공했고 U0005/W0001만 실패했다. 원본 로그에서 `review_analyses.5.analysis.emotions.1`에 Emotion Enum이 아닌 Reader Response 라벨 `QUESTION_CONFUSION`을 넣은 ValidationError가 확인된다. 응답은 `finish_reason=stop`으로 완료됐으며 timeout이나 출력 길이 초과가 아니다. 현재 윈도우 검증 방식에 따라 해당 윈도우 7개 전체가 실패 처리됐다.

총 130.49초, 평균 21.75초로 이번 실행 중 가장 짧은 평균 시간이다. 다만 이 평균에는 실패 윈도우 1개도 포함되므로 42개 전체를 정상 분석한 처리 시간은 아니다. 모두 성공한 Luna는 총 244.47초·평균 40.75초다. 서로 다른 라우터와 출력 제약, 단일 실행이라는 조건 때문에 일반적인 속도 우위로 확대하지 않는다.

## Gemma 실행 실패 원인

- Gemma3: 6개 윈도우 모두 TimeoutError, 약 122초 후 종료. 설정 timeout은 120초이며 응답 내용이 없어 분류 품질을 판단할 수 없다.
- Gemma4: 6개 모두 `Incomplete Ollama response`, `finish_reason=length`. 5개는 completion 4,096토큰에 도달했고 U0004는 prompt 5,190 + completion 3,001 = 8,191토큰으로 컨텍스트 8,192 한계에 근접했다. 출력 예산·컨텍스트 한계에 걸린 것으로 해석된다.

Gemma3의 timeout과 Gemma4의 출력·컨텍스트 예산을 조정해 다시 실행해야 분석 품질을 비교할 수 있다. 공정한 비교를 위해 변경된 설정과 추가 실행을 별도로 기록한다.

## 결론과 다음 평가

현재 실행 결과에서는 GPT-6 Luna가 감성·감정·독자 반응 지표와 전체 정상 출력의 균형에서 가장 높다. GPT-6 Sol은 평균 시간이 가장 짧고 Emotion·Reader Response가 로컬 모델보다 높지만, Enum 오류로 유효율이 83.33%다. 정상 출력된 로컬 모델 중에서는 Llama가 빠르며 Emotion이 높고 Qwen이 Sentiment·Reader Response에서 높다. Gemma 두 모델은 실행 제한을 해결한 재평가가 필요하다. Aspect는 매칭 기준 보완 전 모델 순위를 확정하기 어렵다.

우선순위는 Target 검수 매칭과 neutral 오답 확인, Sol의 Enum 오류 윈도우 재시도 및 출력 제약 검토, Gemma 실행 예산 조정이다. 이번 결과는 42개 리뷰의 단일 실행이므로 일반적인 모델 우열이나 운영 비용 효율까지 확정하지 않는다.

## 원본 보고서

- [Llama](../../../../ai/analysis/evaluation/reports/llama_no_evidence/metrics.json), [오류 로그](../../../../ai/analysis/evaluation/reports/llama_no_evidence/review_errors.csv), [정성 검토](llama_no_evidence/summary.md)
- [Qwen](../../../../ai/analysis/evaluation/reports/qwen_no_evidence/metrics.json), [오류 로그](../../../../ai/analysis/evaluation/reports/qwen_no_evidence/review_errors.csv), [정성 검토](qwen_no_evidence/summary.md)
- [Gemma3](../../../../ai/analysis/evaluation/reports/gemma3_no_evidence/metrics.json), [오류 로그](../../../../ai/analysis/evaluation/reports/gemma3_no_evidence/review_errors.csv)
- [Gemma4](../../../../ai/analysis/evaluation/reports/gemma4_no_evidence/metrics.json), [오류 로그](../../../../ai/analysis/evaluation/reports/gemma4_no_evidence/review_errors.csv)
- [GPT-6 Luna](../../../../ai/analysis/evaluation/reports/gpt6-luna_no_evidence/metrics.json), [오류 로그](../../../../ai/analysis/evaluation/reports/gpt6-luna_no_evidence/review_errors.csv), [정성 검토](gpt6-luna_no_evidence/summary.md)
- [GPT-6 Sol](../../../../ai/analysis/evaluation/reports/gpt6-sol_no_evidence/metrics.json), [오류 로그](../../../../ai/analysis/evaluation/reports/gpt6-sol_no_evidence/review_errors.csv), [정성 검토](gpt6-sol_no_evidence/summary.md)
