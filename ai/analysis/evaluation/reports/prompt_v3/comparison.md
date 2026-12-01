# ReadLoop 한국어 Prompt v3 모델 비교

같은 독후감 42개를 평가한 결과, **GPT-6 Luna**가 Emotion Micro-F1과 Macro-F1에서 가장 높았고, **Gemini 3.8 Flash**가 Reader Response의 두 F1과 Aspect Category Set Macro-F1에서 가장 높았습니다. **Claude Opus 5.5**는 Aspect Category Set Micro-F1에서 가장 높았고, **GPT-6 Sol**은 배치 평균 시간이 가장 짧았습니다.

## 평가 조건

- 사용자 5명의 독후감 42개를 한 배치에 7개씩 처리했습니다. 모든 모델에 본문과 별점을 제공하고 한국어 Prompt v3, Taxonomy v2를 사용했습니다. [한국어 Prompt v3](../../../prompts/system_prompt_v3_ko.txt)
- RunYourAI의 JSON Schema 응답을 사용했습니다. 최대 출력은 8,192토큰, 호출당 제한은 150초, 최대 재시도는 1회입니다. Temperature는 제공자 기본값을 사용했습니다.
- 네 모델 모두 유효 출력은 **42/42**, 시간 측정은 **6/6배치**였습니다. Gold에는 Emotion 56건, Reader Response 40건, Aspect Category Set 65건, 빈도 기준 Aspect 67건이 있습니다. 입력·Gold·예측 파일 해시를 확인하고 저장된 예측으로 점수를 재현했습니다.

## Prompt v3 모델별 점수

점수는 %, 처리 시간은 초입니다.

| 모델 | Sentiment 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Reader Response Micro / Macro-F1 | 총 시간 / 7개당 평균 |
|---|---:|---:|---:|---:|
| [Claude Opus 5.5](claude-opus-5-5/summary.md) | **95.24 / 69.35** | 70.00 / 68.44 | 74.47 / 73.87 | 205.51 / 34.25 |
| [Gemini 3.8 Flash](gemini-3.8-flash/summary.md) | 90.48 / N/A | 74.75 / 74.90 | **82.76 / 82.68** | 213.40 / 35.57 |
| [GPT-6 Luna](gpt-6-luna/summary.md) | **95.24** / N/A | **75.73 / 77.94** | 82.50 / 80.51 | 222.17 / 37.03 |
| [GPT-6 Sol](gpt-6-sol/summary.md) | 90.48 / 61.99 | 70.59 / 73.69 | 81.82 / 81.68 | **140.94 / 23.49** |

Opus와 Luna는 Sentiment에서 **40/42건**으로 동률입니다. Gold의 `neutral`은 0건입니다. Gemini와 Luna는 해당 라벨 예측도 0건이므로 고정 클래스 기준 Sentiment Macro-F1이 N/A입니다. Opus와 Sol에는 각각 `neutral` 오탐 1건이 있어 해당 클래스 F1은 0으로 계산됩니다. [평가 방식](../../../../../docs/analysis/evaluation/README.md)

Gemini의 `metrics.json` 표시값에는 `anthropic/` 접두사가 추가돼 있습니다. 모델 표기는 원본 실행의 요청 모델 `gemini/gemini-3.8-flash`와 응답 모델 `gemini-3.8-flash`를 기준으로 했습니다. [Gemini 지표](gemini-3.8-flash/metrics.json)

### Aspect

Category Set은 리뷰 안에서 같은 Category를 한 번씩 셉니다. Category-only는 등장 횟수까지 비교합니다.

| 모델 | Category Set Micro-F1 | Category Set Macro-F1 | Category-only F1 | Category-only TP / FP / FN |
|---|---:|---:|---:|---:|
| Claude Opus 5.5 | **78.38** | 76.54 | 67.82 | 59 / 48 / 8 |
| Gemini 3.8 Flash | 76.47 | **79.42** | **69.74** | 53 / 32 / 14 |
| GPT-6 Luna | 74.03 | 69.75 | 65.17 | 58 / 53 / 9 |
| GPT-6 Sol | 72.97 | 69.82 | 61.36 | 54 / 55 / 13 |

Opus는 빈도 기준으로 Aspect를 59건 맞히고 8건 놓쳤습니다. Gemini는 53건을 맞히고 14건을 놓쳤으며, 과잉 예측이 32건으로 Opus의 48건보다 적어 Category-only F1이 높았습니다. [Opus 지표](claude-opus-5-5/metrics.json) · [Gemini 지표](gemini-3.8-flash/metrics.json)

## 이전 Few-shot 실행과 비교

같은 모델의 이전 한국어 few-shot 예측을 동일 Gold와 현재 지표로 재채점했습니다. 아래 차이는 **Prompt v3 점수 − 이전 few-shot 점수**입니다. 점수 차이는 %p, 시간 차이는 초입니다. 두 버전 모두 모델마다 한 번씩 실행한 결과입니다. [이전 few-shot 비교](../few-shot/comparison_few_shot.md)

| 모델 | Sentiment 정확도 | Emotion Micro / Macro-F1 | Reader Response Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | 7개당 평균 시간 |
|---|---:|---:|---:|---:|---:|---:|
| Claude Opus 5.5 | +4.76 | −6.19 / −8.83 | −2.45 / −2.21 | +1.56 / +1.61 | +1.15 | +2.68 |
| Gemini 3.8 Flash | −2.38 | −2.18 / −4.05 | +4.50 / +1.03 | +3.48 / +2.66 | +2.17 | +5.52 |
| GPT-6 Luna | −4.76 | +2.14 / +3.94 | +2.95 / +1.07 | +1.05 / −8.64 | +4.06 | +3.98 |
| GPT-6 Sol | −2.38 | −6.77 / −5.39 | +3.56 / +0.97 | −3.22 / −4.48 | −3.41 | +3.27 |

Reader Response의 두 F1은 Gemini·Luna·Sol에서 상승했습니다. Emotion의 두 F1은 Luna에서만 상승했습니다. Aspect Category-only F1은 Luna가 가장 크게 올랐고, Luna의 Category Set Macro-F1은 8.64%p 하락했습니다. 평균 배치 시간은 네 모델 모두 늘었습니다.

## 261118 한국어 실행과 비교

공통 모델 4개의 저장 예측을 동일한 Gold 42개와 Taxonomy v2로 평가했습니다. 두 실행 모두 네 모델의 유효 출력은 42/42입니다. 아래 값은 **Prompt v3 − 261118**이며, 점수 차이는 %p, 7개당 평균 배치 시간 차이는 초입니다. [261118 재평가 보고서](../261118/comparison.md)

| 모델 | Sentiment 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Reader Response Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | 7개당 평균 시간 |
|---|---:|---:|---:|---:|---:|---:|
| [Claude Opus 5.5](../261118/claude-opus5.5sol/metrics.json) | +2.38 / N/A | −7.27 / −13.42 | +2.09 / −0.11 | +1.95 / +3.83 | −1.50 | +0.06 |
| [Gemini 3.8 Flash](../261118/gemini-3.8-flash/metrics.json) | −2.38 / N/A | −3.94 / −8.74 | +12.28 / +6.97 | +5.14 / +3.96 | +1.74 | +9.45 |
| [GPT-6 Luna](../261118/gpt6luna/metrics.json) | +2.38 / N/A | −0.69 / −1.77 | +2.50 / +1.62 | +0.34 / −1.14 | −2.71 | −2.07 |
| [GPT-6 Sol](../261118/gpt6sol/metrics.json) | −7.14 / N/A | −11.01 / −9.48 | +1.38 / −2.28 | −1.35 / −1.52 | −4.92 | +2.49 |

네 모델 모두 Emotion의 두 F1은 하락했고 Reader Response Micro-F1은 상승했습니다. Gemini의 Reader Response Micro-F1은 70.48%에서 82.76%로 가장 크게 올랐고, 평균 배치 시간도 9.45초 늘었습니다. Luna는 평균 배치 시간이 2.07초 줄어든 유일한 모델입니다.

261118의 네 모델은 Gold와 예측 모두 `neutral`이 0건이어서 Sentiment Macro-F1이 N/A이고, 따라서 버전 간 차이도 N/A입니다. 모델·버전별 단일 실행을 비교했으며 261118의 Opus는 재시도 실행입니다. 요청 설정 차이도 관측된 결과에 영향을 줄 수 있습니다.
