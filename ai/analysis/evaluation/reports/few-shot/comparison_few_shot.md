# ReadLoop 한국어 Few-shot 모델 평가 비교

같은 독후감 42개에서 **GPT-6 Luna가 Sentiment 정확도(100.00%)와 Reader Response Micro-F1(79.55%)**에서 가장 높았습니다. **GPT-6 Sol은 Emotion Micro-F1(77.36%)과 Macro-F1(79.08%)이 가장 높았고, 평균 배치 시간도 20.22초로 가장 짧았습니다.** Aspect는 지표별로 최고 실행이 달랐습니다. Claude Haiku 5.5는 Target 매칭 3건으로 가장 많았고, GPT-6 Astra와 Haiku는 Joint 정답이 각각 2건이었습니다.

## 평가 조건

- 사용자 5명의 독후감 42개를 7개씩 6개 배치로 처리했습니다. 모든 모델에 같은 본문과 별점을 제공하고, 한국어 few-shot 프롬프트, Taxonomy v2, Aspect 매칭 v2를 적용했습니다.
- 동일한 RunYourAI 요청 설정을 사용했습니다. JSON Schema 응답, 최대 출력 8,192토큰, 호출당 제한 150초, 최대 재시도 1회입니다. Temperature는 제공자 기본값입니다.
- Gold는 `ai/analysis/data/test/gold.jsonl`입니다. 정답은 Sentiment 42건, Emotion 56건, Reader Response 40건, Aspect 67건입니다. 입력·Gold·예측 파일의 SHA-256을 보고서 기록과 대조했고, 6개 모델의 정량 점수를 저장된 예측에서 재현했습니다.
- 모델별로 한 번 실행한 결과입니다. 시간은 측정된 6개 배치의 실제 경과 시간이며 실패한 배치에서 소요된 시간도 포함합니다. [평가 방식](../../../../../docs/analysis/evaluation/README.md)

## 분류 성능과 처리 시간

모든 점수는 %입니다.

| 모델 | 유효 출력 | Sentiment 정확도 | Sentiment Macro-F1 | Emotion Micro / Macro-F1 | Reader Response Micro / Macro-F1 | 총 시간 / 7개당 평균 (초) |
|---|---:|---:|---:|---:|---:|---:|
| Claude Haiku 5.5 | 42/42 | 78.57 | 59.16 | 66.67 / 68.97 | 76.19 / 73.79 | 158.59 / 26.43 |
| Claude Opus 5.5 | 42/42 | 90.48 | 68.49 | 76.19 / 77.27 | 76.92 / 76.08 | 189.40 / 31.57 |
| Gemini 3.8 Flash | 42/42 | 92.86 | N/A | 76.92 / 78.96 | 78.26 / **81.65** | 180.26 / 30.04 |
| GPT-6 Astra | 35/42 | 78.57 | N/A | 62.07 / 64.69 | 69.88 / 69.23 | 305.55 / 50.93 |
| GPT-6 Luna | 42/42 | **100.00** | N/A | 73.58 / 74.00 | **79.55** / 79.44 | 198.32 / 33.05 |
| GPT-6 Sol | 42/42 | 92.86 | 70.20 | **77.36 / 79.08** | 78.26 / 80.70 | **121.30 / 20.22** |

- **Sentiment Macro-F1**은 고정 4개 클래스 기준입니다. Gold의 `neutral` 정답이 0건이고 Gemini·Astra·Luna도 해당 라벨을 예측하지 않아 세 실행의 Macro-F1은 N/A입니다. 나머지 세 실행은 `neutral` 오탐이 있어 그 클래스 F1이 0으로 정의됩니다. [평가 방식](../../../../../docs/analysis/evaluation/README.md)
- **Emotion**에서 Sol과 Gemini의 점수 차이는 Micro-F1 0.44%p, Macro-F1 0.12%p입니다. **Reader Response**에서는 Luna가 Micro-F1, Gemini가 Macro-F1에서 가장 높았습니다.
- **GPT-6 Astra**는 `U0004/W0001`에서 원격 연결 종료로 리뷰 7개가 실패했습니다. 이 리뷰들도 42개 기준 분류 점수와 유효율에 반영됐습니다.

## Aspect v2

모든 F1은 %입니다. 이번 실행에서는 Target이 연결된 쌍마다 Category도 일치했습니다. 따라서 전체 Target 쌍과 Category 정답 쌍을 기준으로 한 Aspect Sentiment Accuracy가 같습니다.

| 모델 | Category-only F1 | Target F1 | Target + Category F1 | Joint F1 | Target 매칭 수 | Sentiment 정답 / 매칭 |
|---|---:|---:|---:|---:|---:|---:|
| Claude Haiku 5.5 | **68.35** | **3.80** | **3.80** | 2.53 | **3** | 2/3 |
| Claude Opus 5.5 | 66.67 | 2.26 | 2.26 | 0.00 | 2 | 0/2 |
| Gemini 3.8 Flash | 67.57 | 0.00 | 0.00 | 0.00 | 0 | N/A (0/0) |
| GPT-6 Astra | 60.26 | 2.56 | 2.56 | **2.56** | 2 | 2/2 |
| GPT-6 Luna | 61.11 | 1.11 | 1.11 | 1.11 | 1 | 1/1 |
| GPT-6 Sol | 64.77 | 1.14 | 1.14 | 1.14 | 1 | 1/1 |

- **Category-only F1**은 리뷰별 Category 빈도의 일치도입니다. Haiku는 Category 일치 54건에 예측 91건, Opus는 일치 59건에 예측 110건이었습니다. 예측 수와 일치 수가 함께 F1에 반영돼 Haiku의 점수가 더 높았습니다.
- **Joint F1**에서 Astra는 2.56%, Haiku는 2.53%였습니다. 두 모델의 Joint 정답은 각각 2건이고, 전체 예측 Aspect가 Astra 89건, Haiku 91건이어서 분모에 차이가 났습니다. Astra의 배치 실패도 유효 출력 수와 함께 고려해야 합니다.
- **Target 매칭**은 6개 결과를 합쳐 9쌍이었고, 모두 정규화 문자열 일치(`exact`)였습니다. 승인된 동의어·의미 매칭 규칙 파일을 사용하지 않았습니다. Gemini처럼 Category-only가 67.57%이고 연결된 Target이 0건인 경우, 미매칭 목록을 검수해야 표현 차이와 실제 대상 누락·과잉 추출을 구분할 수 있습니다.
