# ReadLoop 한국어 Prompt v1 모델 비교

리뷰 49건을 평가한 결과, **GPT-6 Sol**이 Sentiment 정확도(97.96%, 48/49건)와 평균 배치 시간(18.20초)에서 앞섰습니다. **GPT-6 Luna**는 Emotion의 두 F1과 Reader Response Micro-F1이 가장 높았습니다. Aspect에서는 **Gemini 3.8 Flash**가 카테고리 집합 Micro-F1, **Claude Opus 5.5**가 카테고리 집합 Macro-F1과 빈도 기준 F1에서 가장 높았습니다.

## 평가 조건

사용자 5명의 한국어 리뷰 49건을 본문과 별점으로 제공했습니다. 모델마다 같은 입력과 Gold를 사용했으며, 한국어 Prompt v1과 Taxonomy v2로 리뷰 7건씩 7개 배치를 처리했습니다. RunYourAI에서 JSON Schema 응답, 최대 출력 8,192토큰, 요청당 제한 150초, 최대 재시도 1회를 설정했습니다. 다섯 모델 모두 유효 출력은 **49/49건**, 시간 측정은 **7/7배치**였습니다. 점수와 시간은 모델별 단일 실행에서 관찰한 예비 평가 결과입니다. [입력](../../../../data/test/input.jsonl) · [Gold](../../../../data/test/gold.jsonl) · [저장 예측](../../../../runs/test_49/prompt_v1)

## 모델별 점수와 처리 시간

점수는 %, 시간은 초입니다. F1 두 값을 나란히 표시한 열은 Micro-F1, Macro-F1 순입니다. Aspect Set은 리뷰별 카테고리의 존재 여부를, Category-only는 카테고리별 항목 수를 채점합니다. Aspect 대상 문구와 대상별 Sentiment는 별도 매칭 진단에서 확인할 수 있습니다. [평가 지표 정의](../../../../../../docs/analysis/evaluation/README.md#평가-지표)

| 모델 | Sentiment 정답 · 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | Reader Response Micro / Macro-F1 | 총 시간 / 배치 평균 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-6 Sol | **48/49 · 97.96 / 97.96** | 77.92 / 81.23 | 78.43 / 76.83 | 65.08 | 78.26 / **79.93** | **127.42 / 18.20** |
| Claude Haiku 5.5 | 39/49 · 79.59 / 61.09 | 69.80 / 71.55 | 78.53 / 72.38 | 65.52 | 70.97 / 67.57 | 128.05 / 18.29 |
| Gemini 3.8 Flash | 43/49 · 87.76 / 64.58 | 78.32 / 82.30 | **79.33** / 76.34 | 66.36 | 75.63 / 76.31 | 143.18 / 20.45 |
| GPT-6 Luna | 47/49 · 95.92 / 89.26 | **80.58 / 84.55** | 75.76 / 74.14 | 63.56 | **82.00** / 78.87 | 177.06 / 25.29 |
| Claude Opus 5.5 | 47/49 · 95.92 / 90.69 | 78.21 / 81.69 | 79.02 / **78.15** | **68.31** | 76.67 / 74.90 | 219.27 / 31.32 |

모델별 원본 지표를 확인할 수 있습니다. [Sol](gpt-6-sol/metrics.json) · [Haiku](claude-haiku-5-5/metrics.json) · [Gemini](gemini-3.8-flash/metrics.json) · [Luna](gpt-6-luna/metrics.json) · [Opus](claude-opus-5-5/metrics.json)

Sol과 Haiku의 평균 배치 시간 차이는 **0.09초**였고, Sentiment 정답 수는 Sol이 **9건** 더 많았습니다. Gemini와 Opus의 Aspect Set Micro-F1 차이는 **0.31%p**였습니다. Opus는 배치당 **31.32초**로 다섯 모델 중 가장 오래 걸렸습니다.

## 라벨별 적중과 오류

각 셀은 적중(TP), 오탐(FP), 누락(FN) 순입니다.

| 모델 | Emotion TP / FP / FN | Aspect Category-only TP / FP / FN | Reader Response TP / FP / FN |
| --- | ---: | ---: | ---: |
| GPT-6 Sol | 60 / 30 / 4 | 82 / 58 / 30 | 45 / 20 / 5 |
| Claude Haiku 5.5 | 52 / 33 / 12 | 76 / 44 / 36 | 44 / 30 / 6 |
| Gemini 3.8 Flash | 56 / 23 / 8 | 71 / 31 / 41 | 45 / 24 / 5 |
| GPT-6 Luna | 56 / 19 / 8 | 75 / 49 / 37 | 41 / 9 / 9 |
| Claude Opus 5.5 | 61 / 31 / 3 | 83 / 48 / 29 | 46 / 24 / 4 |

- **Emotion**에서 Luna의 오탐은 19건으로 가장 적었고, Opus의 누락은 3건으로 가장 적었습니다. `Interest`는 모든 모델에서 감정 오탐이 가장 많은 라벨로, 모델당 12~19건이었습니다.
- **Aspect Category-only**에서 Opus는 적중이 83건으로 가장 많고 누락이 29건으로 가장 적었습니다. Gemini는 오탐이 31건으로 가장 적었고 누락이 41건으로 가장 많았습니다.
- **Reader Response**에서 Luna는 오탐이 9건으로 가장 적고 누락도 9건으로 가장 많았습니다. Opus는 정답 반응 50건 중 46건을 찾아 누락이 가장 적었습니다.

## 추가 배치 U0001 W0003

아래 점수는 전체 평가에 포함된 `R0015`~`R0021`의 저장 예측을 같은 기준으로 집계한 값입니다. W0003에는 전체 Aspect 정답 112건 중 **45건(40.18%)**과 Sentiment `neutral` 정답 **2건 모두**가 들어 있습니다. [Gold](../../../../data/test/gold.jsonl) · [저장 예측](../../../../runs/test_49/prompt_v1)

| 모델 | Sentiment 정답 | Emotion Micro-F1 (%) | Aspect Set Micro-F1 (%) | Aspect Category-only F1 (%) | Aspect 빈도 기준 누락 | Reader Response Micro-F1 (%) | 배치 시간 (초) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-6 Sol | **7/7** | 66.67 | 87.50 | 60.00 | 24/45 | 90.00 | 20.03 |
| Claude Haiku 5.5 | 5/7 | 66.67 | 82.61 | 58.82 | 25/45 | 66.67 | **18.47** |
| Gemini 3.8 Flash | 5/7 | 63.16 | 83.72 | 56.25 | 27/45 | 90.00 | 48.56 |
| GPT-6 Luna | 6/7 | **77.78** | 86.36 | 58.46 | 26/45 | 88.89 | 28.01 |
| Claude Opus 5.5 | **7/7** | 66.67 | **89.80** | **63.89** | **22/45** | **94.74** | 33.08 |

`neutral`인 `R0017`과 `R0018`을 모두 맞힌 모델은 Sol과 Opus였습니다. Luna는 `R0018`만 맞혔고 Gemini와 Haiku는 두 건 모두 `positive`로 분류했습니다.

W0003에서 다섯 모델 모두 Aspect Set Micro-F1이 **82.61% 이상**이었습니다. 빈도 기준 누락은 **45건 중 22~27건**이었습니다. `R0020`의 Gold에는 Aspect가 11건 있으며 모델은 3~5건을 출력했습니다. 같은 리뷰에서 여러 사건이나 주제가 동일한 카테고리에 속할 때, 카테고리 발견과 개별 항목 포착의 격차가 커질 수 있습니다.
