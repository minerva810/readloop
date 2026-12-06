# ReadLoop 한국어 Prompt v5 모델별 성능 비교

**Claude Opus 5.5**는 Emotion과 Aspect Category Set의 Micro·Macro-F1에서 가장 높았습니다. Opus는 Aspect Category-only F1에서도 가장 높았습니다. **Gemini 3.8 Flash**는 Reader Response의 두 F1에서, **GPT-6 Sol**은 처리 속도에서 앞섰습니다. Sentiment 정확도는 **GPT-6 Luna와 GPT-6 Sol**이 41/42건으로 동률입니다.

## 중간 성과 요약

**v1~v5 종합 우수 조합은 v1(0-shot) + GPT-6 Sol**입니다. 비교용 종합 점수는 따로 산정하지 않고, 네 지표와 처리 시간을 함께 봤습니다. Sentiment 정확도 **97.62%**, Emotion Macro-F1 **83.17%**, Aspect Set Micro-F1 **74.32%**, Reader Response Micro-F1 **80.43%**를 기록했고, 리뷰 7개를 평균 **21.00초**에 처리했습니다. 감정과 독자 반응을 두루 잘 포착하면서 빠른 조합입니다. **v5 안에서는 Claude Opus 5.5**가 종합 후보입니다. v5에서 Emotion과 Aspect Set의 두 F1이 모두 가장 높았고, Reader Response Micro-F1도 **79.55%**였습니다. [버전별 지표 추이](version_trends_v1_v5.png)

| 지표·방면 | v1~v5 우수 조합 | 이유 |
|---|---|---|
| Sentiment 정확도 | v2(Few-shot) + GPT-6 Luna | **100.00%**로 리뷰 42개를 모두 맞혔습니다. |
| Emotion Macro-F1 | v1(0-shot) + Gemini 3.8 Flash | 감정 클래스별 F1을 같은 비중으로 평균한 점수가 **83.64%**로 가장 높았습니다. |
| Aspect Set Micro-F1 | v3 + Claude Opus 5.5 | 리뷰별 카테고리 탐지에서 **78.38%**로 가장 높았습니다. v5의 같은 모델도 **78.01%**였습니다. |
| Reader Response Micro-F1 | v5 + Gemini 3.8 Flash | **84.09%**로 가장 높았고, v5 모델 중 정답 반응 누락이 **3건**으로 가장 적었습니다. |
| 처리 속도 | v1(0-shot) + Claude Haiku 5.5 | 유효 출력 42/42개를 확보한 실행 중 평균 **19.26초/배치**로 가장 빨랐습니다. v5에서는 GPT-6 Sol이 **21.50초/배치**로 가장 빨랐습니다. |

v5의 **Aspect Category-only F1**은 Claude Opus 5.5가 **70.00%**로 가장 높았습니다. 카테고리별 횟수를 비교할 때 적중이 56건으로 가장 많고 누락이 11건으로 가장 적었습니다. 이 비교는 한국어 리뷰 42개에 대한 모델·버전별 단일 실행을 기준으로 합니다.

## 평가 조건

사용자 5명의 독후감 42개를 본문과 별점으로 제공했고, 한국어 Prompt v5와 Taxonomy v2를 적용했습니다. RunYourAI에서 JSON Schema 응답, 7개씩 6배치, 최대 출력 8,192토큰, 호출당 제한 150초, 최대 재시도 1회를 사용했습니다. 네 모델 모두 **42/42개 출력이 유효**했고 시간은 **6/6배치**에서 기록됐습니다. 저장 예측을 현재 평가기로 재채점해 점수와 시간을 확인했습니다. [실행 프롬프트](../../../prompts/system_prompt_v5_ko.txt) · [현재 평가 기준](../../../../../docs/analysis/evaluation/README.md)

## 모델별 점수

점수는 %, 시간은 초입니다. Aspect Set은 리뷰별 카테고리 존재를, Category-only는 카테고리별 등장 횟수를 비교합니다.

| 모델 | Sentiment 정답 · 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | Reader Response Micro / Macro-F1 | 총 시간 / 평균 배치 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Claude Opus 5.5](claude-opus-5-5/metrics.json) | 40/42 · 95.24 / 69.35 | 76.47 / 78.58 | 78.01 / 80.41 | 70.00 | 79.55 / 77.89 | 179.83 / 29.97 |
| [Gemini 3.8 Flash](gemini-3.8-flash/metrics.json) | 37/42 · 88.10 / N/A | 76.00 / 78.29 | 75.97 / 78.04 | 66.67 | 84.09 / 82.52 | 164.88 / 27.48 |
| [GPT-6 Luna](gpt-6-luna/metrics.json) | 41/42 · 97.62 / N/A | 74.51 / 76.19 | 75.00 / 79.78 | 67.08 | 79.01 / 77.09 | 187.32 / 31.22 |
| [GPT-6 Sol](gpt-6-sol/metrics.json) | 41/42 · 97.62 / N/A | 70.71 / 72.91 | 70.00 / 72.76 | 61.73 | 80.00 / 77.72 | 128.99 / 21.50 |

Gold에서 `neutral`은 0건입니다. Gemini·Luna·Sol은 해당 라벨 예측도 0건이어서 고정 클래스 Sentiment Macro-F1이 N/A입니다. Opus는 `neutral` 오탐이 있어 해당 클래스 F1이 0으로 계산됩니다.

## 오탐과 누락

각 셀은 **TP / FP / FN**입니다. SETTING_CONTEXT는 리뷰별 카테고리 집합에서 집계했습니다. Gold의 SETTING_CONTEXT는 모델당 1건이므로, 해당 라벨은 아래 원시 건수와 함께 해석합니다.

| 모델 | Emotion | Aspect Category-only | SETTING_CONTEXT | Reader Response |
| --- | ---: | ---: | ---: | ---: |
| Claude Opus 5.5 | 39 / 7 / 17 | 56 / 37 / 11 | 1 / 0 / 0 | 35 / 13 / 5 |
| Gemini 3.8 Flash | 38 / 6 / 18 | 50 / 33 / 17 | 1 / 0 / 0 | 37 / 11 / 3 |
| GPT-6 Luna | 38 / 8 / 18 | 54 / 40 / 13 | 1 / 0 / 0 | 32 / 9 / 8 |
| GPT-6 Sol | 35 / 8 / 21 | 50 / 45 / 17 | 1 / 0 / 0 | 34 / 11 / 6 |

Gemini는 Reader Response 누락이 3건으로 가장 적었고, Luna는 과잉 예측이 9건으로 가장 적었습니다. 네 모델 모두 COGNITIVE_RESPONSE 오탐이 5~6건이었습니다.

## Prompt v4 대비 변화

공통 모델 4개에서 **v5 − v4**를 계산했습니다. 점수 차이는 %p, 시간 차이는 초입니다. Sentiment Macro-F1은 공통 모델 모두 두 버전 중 적어도 하나가 N/A입니다. [Prompt v4 비교](../prompt_v4/comparison.md)

| 모델 | Sentiment 정확도 | Emotion Micro-F1 | Aspect Set Micro-F1 | Aspect Category-only F1 | Reader Response Micro-F1 | 평균 배치 시간 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Claude Opus 5.5 | -2.38 | +4.47 | +2.67 | +6.00 | +1.28 | -6.15 |
| Gemini 3.8 Flash | -4.76 | +7.96 | +4.76 | +4.42 | +4.57 | -13.21 |
| GPT-6 Luna | +2.38 | +1.78 | +0.52 | +4.22 | -0.99 | -12.60 |
| GPT-6 Sol | +2.38 | -1.84 | -0.34 | +3.16 | +1.35 | -3.88 |

공통 네 모델에서 Aspect Category-only F1이 상승하고 평균 배치 시간이 줄었습니다. Gemini는 Reader Response Micro-F1이 가장 크게 올랐습니다. 각 모델·버전 조합은 한 번의 실행으로, 차이는 해당 실행에서 관찰된 값입니다.

## v1(261118) 대비 변화

261118 한국어 실행과 v5의 공통 모델 4개가 같은 입력·Gold 42개와 Taxonomy v2로 채점됐습니다. 양쪽 모두 모델별 유효 출력은 42/42개였습니다. 아래는 **v5 − v1**이며, 점수 차이는 %p, 리뷰 7개당 평균 배치 시간 차이는 초입니다. [261118 재평가 보고서](../261118/comparison.md)

| 모델 | Sentiment 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | Reader Response Micro / Macro-F1 | 평균 배치 시간 |
|---|---:|---:|---:|---:|---:|---:|
| Claude Opus 5.5 | +2.38 / N/A | −0.80 / −3.28 | +1.58 / +7.70 | +0.68 | +7.16 / +3.91 | −4.22 |
| Gemini 3.8 Flash | −4.76 / N/A | −2.69 / −5.35 | +4.64 / +2.58 | −1.33 | +13.61 / +6.80 | +1.37 |
| GPT-6 Luna | +4.76 / N/A | −1.91 / −3.52 | +1.32 / +8.89 | −0.80 | −0.99 / −1.80 | −7.88 |
| GPT-6 Sol | 0.00 / N/A | −10.89 / −10.26 | −4.32 / +1.42 | −4.55 | −0.43 / −6.24 | +0.50 |

- **Emotion**의 두 F1은 네 모델 모두 하락했습니다. Micro-F1 하락 폭은 Opus가 0.80%p로 가장 작았습니다.
- **Aspect Set Macro-F1**은 네 모델 모두 상승했습니다. Category-only F1은 Opus에서 상승했습니다. `SETTING_CONTEXT`는 양쪽 모두 모든 모델이 Gold 1건을 찾았고, 모델별 오탐을 합산하면 **6건 → 0건**으로 줄었습니다.
- **Reader Response**의 두 F1은 Gemini와 Opus에서 함께 상승했습니다. Gemini의 Micro-F1은 **70.48% → 84.09%**였고, Opus는 Micro-F1이 **7.16%p** 오르면서 평균 배치 시간도 **4.22초** 줄었습니다.
- **Sentiment 정확도**는 Luna와 Opus에서 상승했고 Sol은 유지했습니다. Gemini는 **39/42 → 37/42**로 하락했습니다. 261118의 네 모델 모두 Sentiment Macro-F1이 N/A여서 차이도 N/A입니다.

모델·버전별 단일 실행을 비교했습니다. 261118의 Opus는 재시도 실행이며, 요청 설정 차이도 점수와 시간에 영향을 줄 수 있습니다.

## v1~v5 주요 지표 추이

![v1~v5 모델별 Sentiment 정확도, Emotion Macro-F1, Aspect Set Micro-F1, Reader Response Micro-F1](version_trends_v1_v5.png)

동일한 Gold 42개로 두 버전 이상에 실행 기록이 있는 한국어 모델 6개를 비교했습니다. 그래프의 공백은 비교 대상 점수가 없는 구간입니다. Astra는 v1과 v2에서 각각 35/42개가 유효했고, 실패 리뷰도 현재 채점 기준에 따라 반영했습니다.
