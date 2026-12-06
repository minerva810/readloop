# ReadLoop 한국어 Prompt v5 모델 비교

최신 Gold로 채점한 리뷰 49건에서 **GPT-6 Sol과 GPT-6 Luna**가 Sentiment 정확도 **97.96%**(48/49건)로 공동 1위였습니다. **Gemini 3.8 Flash**는 Emotion의 두 F1과 Reader Response Micro-F1에서 가장 높았고, 평균 **14.79초/배치**로 가장 빨랐습니다. **Claude Opus 5.5**는 Aspect의 세 F1에서, **GPT-6 Sol**은 Reader Response Macro-F1에서 앞섰습니다.

## 평가 조건과 Gold 변경

사용자 5명의 한국어 리뷰 본문과 별점을 7건씩 7개 배치로 제공했습니다. 한국어 Prompt v5와 Taxonomy v2를 적용했습니다. RunYourAI 요청은 JSON Schema 응답, 최대 출력 8,192토큰, 요청당 제한 150초, 최대 재시도 1회로 설정했습니다. 다섯 모델 모두 리뷰 **49/49건**의 출력이 유효했고, **7/7배치**의 시간이 기록됐습니다. Haiku의 `U0005 / W0001`은 첫 응답이 출력 한도에 도달해 재시도했으며 배치 전체에 46.06초가 걸렸습니다. [프롬프트](../../../../prompts/system_prompt_v5_ko.txt) · [입력](../../../../data/test/input.jsonl) · [저장 예측](../../../../runs/test_49/prompt_v5)

v5의 모델별 평가 파일은 모두 현재 Gold(`9d8f729a`)와 해당 모델의 저장 예측을 참조합니다. v1 보고서에 보존된 Gold와 비교하면 리뷰 5건에서 Emotion 라벨 5개와 Reader Response 라벨 1개가 빠졌습니다. 아래 점수와 버전 차이는 모두 현재 Gold를 적용한 값입니다. [현재 Gold](../../../../data/test/gold.jsonl) · [이전 Gold가 포함된 v1 평가 파일](../prompt_v1/gpt-6-sol/metrics.json)

| 리뷰 | 변경 항목 | 삭제된 Gold 라벨 |
| --- | --- | --- |
| `U0001 / W0001 / R0002` | Emotion | `Joy` |
| `U0001 / W0003 / R0017` | Reader Response | `AGREEMENT` |
| `U0001 / W0003 / R0020` | Emotion | `Empathy` |
| `U0002 / W0001 / R0005` | Emotion | `Surprise` |
| `U0003 / W0001 / R0001` | Emotion | `Sadness`, `Disappointment_Boredom` |

## 모델별 점수와 처리 시간

점수는 %, 시간은 초입니다. Aspect Set은 리뷰별 카테고리의 존재 여부를, Category-only는 해당 카테고리의 항목 수를 채점합니다. 대상 문구와 대상별 Sentiment는 별도 매칭 진단에서 확인할 수 있습니다. [평가 지표 정의](../../../../../../docs/analysis/evaluation/README.md#평가-지표)

| 모델 | Sentiment 정답 · 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | Reader Response Micro / Macro-F1 | 총 시간 / 배치 평균 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-6 Sol | **48/49 · 97.96** / **97.96** | 70.48 / 72.39 | 70.72 / 68.72 | 60.79 | 82.35 / **81.96** | 182.52 / 26.07 |
| Claude Haiku 5.5 | 35/49 · 71.43 / 65.86 | 75.23 / 75.17 | 76.84 / 75.61 | 63.30 | 74.29 / 70.32 | 157.56 / 22.51 |
| Gemini 3.8 Flash | 45/49 · 91.84 / 84.47 | **79.25** / **81.10** | 73.68 / 71.84 | 60.09 | **84.11** / 81.69 | **103.52 / 14.79** |
| GPT-6 Luna | **48/49 · 97.96** / **97.96** | 77.19 / 80.12 | 72.22 / 71.87 | 60.83 | 82.83 / 79.64 | 204.47 / 29.21 |
| Claude Opus 5.5 | 47/49 · 95.92 / 95.69 | 73.87 / 76.01 | **77.17** / **78.27** | **63.48** | 79.25 / 76.26 | 226.92 / 32.42 |

Gemini는 Emotion 오탐이 **5건**, Reader Response 누락이 **4건**으로 각각 가장 적었습니다. Luna는 Emotion 누락이 **15건**으로 가장 적었고, Opus는 Aspect 빈도 기준으로 정답 112건 중 **73건**을 찾아 가장 많이 적중했습니다. [Sol 지표](gpt-6-sol/metrics.json) · [Haiku 지표](claude-haiku-5-5/metrics.json) · [Gemini 지표](gemini-3.8-flash/metrics.json) · [Luna 지표](gpt-6-luna/metrics.json) · [Opus 지표](claude-opus-5-5/metrics.json)

## 라벨별 적중과 오류

각 셀은 적중(TP), 오탐(FP), 누락(FN) 순입니다.

| 모델 | Emotion TP / FP / FN | Aspect Category-only TP / FP / FN | Reader Response TP / FP / FN |
| --- | ---: | ---: | ---: |
| GPT-6 Sol | 37 / 9 / 22 | 69 / 46 / 43 | 42 / 11 / 7 |
| Claude Haiku 5.5 | 41 / 9 / 18 | 69 / 37 / 43 | 39 / 17 / 10 |
| Gemini 3.8 Flash | 42 / 5 / 17 | 64 / 37 / 48 | 45 / 13 / 4 |
| GPT-6 Luna | 44 / 11 / 15 | 66 / 39 / 46 | 41 / 9 / 8 |
| Claude Opus 5.5 | 41 / 11 / 18 | 73 / 45 / 39 | 42 / 15 / 7 |

## 추가 배치 U0001 W0003

`R0015`~`R0021`은 전체 Aspect 정답 112건 중 **45건(40.18%)**을 포함합니다. 이 배치의 현재 Gold에는 Emotion 7건과 Reader Response 9건이 있습니다. [Gold](../../../../data/test/gold.jsonl) · [리뷰 원문](../input_reviews.md#u0001-w0003)

| 모델 | Sentiment 정답 | Emotion Micro-F1 (%) | Aspect Set Micro-F1 (%) | Aspect Category-only F1 (%) | Aspect 빈도 기준 누락 | Reader Response Micro-F1 (%) | 배치 시간 (초) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-6 Sol | **7/7** | 85.71 | 76.92 | 58.46 | 26/45 | **100.00** | 22.83 |
| Claude Haiku 5.5 | 4/7 | 83.33 | 71.43 | 49.23 | 29/45 | 84.21 | 17.29 |
| Gemini 3.8 Flash | 6/7 | 76.92 | 73.17 | 50.79 | 29/45 | 94.12 | **12.63** |
| GPT-6 Luna | **7/7** | **92.31** | 76.92 | 52.46 | 29/45 | **100.00** | 34.33 |
| Claude Opus 5.5 | **7/7** | 71.43 | **84.44** | **58.82** | **25/45** | 94.74 | 34.06 |

Sol·Luna·Opus는 Sentiment 7건을 모두 맞혔고, Sol과 Luna는 Reader Response 정답 9건도 모두 찾았습니다. 다섯 모델의 Aspect 빈도 기준 누락은 **25~29건**이었습니다.

## Prompt v1 대비 변화

모델별 요청 설정이 같은 v1·v5의 저장 예측을 현재 Gold와 Taxonomy v2로 동일하게 채점했습니다. v1의 기존 보고서는 이전 Gold를 사용합니다. 표는 반올림 전 값으로 계산한 **v5 − v1**이며, 점수 차이는 %p, 시간 차이는 초입니다. 모델과 프롬프트 조합마다 단일 실행의 결과입니다. [v1 저장 예측](../../../../runs/test_49/prompt_v1) · [v1 기존 비교 문서](../prompt_v1/comparison.md)

| 모델 | Sentiment 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | Reader Response Micro / Macro-F1 | 배치 평균 시간 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPT-6 Sol | 0.00 / 0.00 | -7.38 / -9.48 | -7.71 / -8.11 | -4.29 | +3.41 / +0.18 | +7.87 |
| Claude Haiku 5.5 | -8.16 / +4.76 | +5.78 / +2.36 | -1.70 / +3.23 | -2.21 | +2.74 / +1.54 | +4.22 |
| Gemini 3.8 Flash | +4.08 / +19.89 | -0.46 / -3.71 | -5.65 / -4.50 | -6.26 | +7.84 / +3.90 | -5.67 |
| GPT-6 Luna | +2.04 / +8.70 | -6.39 / -8.50 | -3.54 / -2.27 | -2.73 | 0.00 / -1.01 | +3.92 |
| Claude Opus 5.5 | 0.00 / +5.01 | -2.95 / -3.04 | -1.85 / +0.12 | -4.83 | +1.93 / +0.63 | +1.09 |

- **Emotion** Micro-F1은 Haiku에서 **5.78%p** 상승했고 네 모델에서 하락했습니다. 모델 5개의 오탐은 **144 → 45건**, 누락은 **18 → 90건**이었습니다.
- **Aspect** Set Micro-F1과 Category-only F1은 다섯 모델 모두 하락했습니다. 빈도 기준 오탐은 **230 → 204건**, 누락은 **173 → 219건**이었습니다.
- **Reader Response** Micro-F1은 네 모델에서 상승했고 Luna는 유지했습니다. Gemini는 적중 **45건**과 누락 **4건**을 유지했고, 오탐이 **24 → 13건**으로 줄면서 Micro-F1이 **7.84%p** 올랐습니다.
- **처리 시간**은 Gemini에서만 줄었습니다. Gemini의 W0003은 **48.56초 → 12.63초**, 나머지 6개 배치 평균은 **15.77초 → 15.15초**였습니다.

## Emotion과 Aspect 점수가 낮은 이유

모델 5개의 TP·FP·FN을 합산하면 Emotion의 재현율은 **69.49%**, Reader Response는 **85.31%**였습니다. Sentiment는 별점을 보조 근거로 리뷰마다 전체 평가를 하나씩 분류합니다. Reader Response는 한 리뷰에서 같은 라벨을 한 번만 세고, Aspect 빈도 평가는 같은 카테고리 안의 서로 다른 대상 수까지 비교합니다. [평가 지표 정의](../../../../../../docs/analysis/evaluation/README.md#평가-지표)

| 지표 | TP / FP / FN | 정밀도 (%) | 재현율 (%) | 합산 F1 (%) |
| --- | ---: | ---: | ---: | ---: |
| Reader Response | 209 / 65 / 36 | 76.28 | 85.31 | 80.54 |
| Emotion | 205 / 45 / 90 | 82.00 | 69.49 | 75.23 |
| Aspect Category Set | 331 / 117 / 114 | 73.88 | 74.38 | 74.13 |
| Aspect Category-only | 341 / 204 / 219 | 62.57 | 60.89 | 61.72 |

**Emotion** 누락 증가분 72건 중 60건(83.33%)은 `Empathy`(2 → 27건), `Interest`(3 → 27건), `Surprise`(3 → 14건)에 집중됐습니다. 예를 들어 `U0001 / W0001 / R0001`에서 인물의 내면 탐색이 인상 깊었다는 평가에 Gold는 `Interest`를 부여했고, v5의 다섯 모델은 모두 감정 배열을 비웠습니다. `U0003 / W0001 / R0004`에서는 다섯 모델 모두 `Sadness`를 찾았고 Gold의 `Empathy`를 놓쳤습니다. v5가 관심과 공감에 요구하는 근거의 범위가 Gold와 갈리는 사례입니다. [Prompt v5](../../../../prompts/system_prompt_v5_ko.txt) · [Gold](../../../../data/test/gold.jsonl)

**Aspect** 빈도 기준 누락 219건 중 138건(63.01%)이 W0003에 집중됐습니다. `R0020`에서 Sol은 사냥 놀이와 사이먼의 죽음을 한 항목으로, 돼지의 죽음과 랠프 포위를 또 한 항목으로 묶었습니다. Gold는 네 사건을 각각 라벨링했습니다. `U0005 / W0001 / R0007`에서는 Gold의 `TOPIC_IDEA` 한 건을 다섯 모델 모두 책의 설명으로 보고 `ARGUMENT_INFORMATION`으로 분류했습니다. 전체 빈도 기준 누락에서 `TOPIC_IDEA` 89건과 `EVENT_EXAMPLE` 60건이 **149/219건(68.04%)**을 차지했습니다. [Gold](../../../../data/test/gold.jsonl) · [Sol 저장 예측](../../../../runs/test_49/prompt_v5/gpt-6-sol.jsonl)

v1과 v5는 여러 규칙이 함께 달라졌습니다. 위 사례는 라벨의 근거, 대상 범위, 카테고리 경계에서 불일치가 발생한 지점을 보여줍니다. 개별 규칙의 영향은 이 비교에서 분리하기 어렵습니다.
