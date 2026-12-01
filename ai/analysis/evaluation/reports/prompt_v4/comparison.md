# ReadLoop 한국어 Prompt v4 모델 비교

**Claude Opus 5.5**가 Sentiment 정확도와 Aspect Category Set Micro-F1에서 가장 높았고, **GPT-6 Luna**가 Emotion의 두 F1과 Aspect Category Set Macro-F1에서 가장 높았습니다. **Gemini 3.8 Flash**는 Reader Response Macro-F1, **GPT-6 Sol**은 처리 시간에서 앞섰습니다. v3와 비교하면 네 모델 모두 Category-only F1이 내려갔고 평균 배치 시간이 늘었습니다.

## 평가 조건

- 모델 4개에 사용자 5명의 독후감 42개를 본문과 별점으로 제공했습니다. 한국어 Prompt v4, Taxonomy v2, 7개씩 6개 배치를 사용했습니다. Gold에는 Emotion 56건, Reader Response 40건, Aspect Category Set 65건, 빈도 기준 Aspect 67건이 있습니다. [한국어 Prompt v4](../../../prompts/system_prompt_v4_ko.txt)
- v3와 v4의 입력·Gold 해시, 모델별 요청 설정, 배치·프로필 프롬프트 해시가 일치했습니다. 공통 호출 조건은 RunYourAI, JSON Schema 응답, 최대 출력 8,192토큰, 호출당 제한 150초, 최대 재시도 1회, 제공자 기본 Temperature입니다.
- 두 버전 모두 네 모델이 **42/42개 유효 출력**을 냈고 시간은 **6/6배치**에서 측정했습니다. 저장된 예측으로 비교 점수를 재현했습니다. 각 모델·버전 조합의 결과는 한 번의 실행에서 관찰한 값입니다. [평가 방식](../../../../../docs/analysis/evaluation/README.md)

## Prompt v4 모델별 점수

점수는 %, 처리 시간은 초입니다.

| 모델 | Sentiment 정확도 / Macro-F1 | Emotion Micro / Macro-F1 | Reader Response Micro / Macro-F1 | 총 시간 / 7개당 평균 |
|---|---:|---:|---:|---:|
| [Claude Opus 5.5](claude-opus-5-5/summary.md) | **97.62** / N/A | 72.00 / 73.17 | 78.26 / 76.32 | 216.74 / 36.12 |
| [Gemini 3.8 Flash](gemini-3.8-flash/summary.md) | 92.86 / 64.77 | 68.04 / 68.82 | 79.52 / **81.22** | 244.12 / 40.69 |
| [GPT-6 Luna](gpt-6-luna/summary.md) | 95.24 / N/A | **72.73 / 74.92** | **80.00** / 78.20 | 262.94 / 43.82 |
| [GPT-6 Sol](gpt-6-sol/summary.md) | 95.24 / N/A | 72.55 / 73.44 | 78.65 / 76.79 | **152.26 / 25.38** |

Opus는 Sentiment를 **41/42건**, Luna와 Sol은 **40/42건**, Gemini는 **39/42건** 맞혔습니다. Gold의 `neutral`은 0건입니다. Gemini만 `neutral` 오탐이 1건 있어 해당 클래스 F1이 0으로 정의됩니다. 나머지 세 모델은 `neutral` 정답과 예측이 모두 0건이어서 고정 클래스 기준 Macro-F1이 N/A입니다. [평가 방식](../../../../../docs/analysis/evaluation/README.md)

### Aspect

Category Set은 리뷰 안에서 각 Category를 한 번씩 셉니다. Category-only는 같은 Category의 등장 횟수까지 비교합니다.

| 모델 | Category Set Micro-F1 | Category Set Macro-F1 | Category-only F1 | Category-only TP / FP / FN |
|---|---:|---:|---:|---:|
| Claude Opus 5.5 | **75.34** | 73.68 | **64.00** | 56 / 52 / 11 |
| Gemini 3.8 Flash | 71.21 | 73.30 | 62.25 | 47 / 37 / 20 |
| GPT-6 Luna | 74.48 | **74.15** | 62.86 | 55 / 53 / 12 |
| GPT-6 Sol | 70.34 | 65.53 | 58.56 | 53 / 61 / 14 |

Opus는 빈도 기준 적중 56건으로 가장 많았고, Gemini는 과잉 예측 37건으로 가장 적었습니다. Gemini는 누락도 20건으로 가장 많아 Category-only F1에서 Opus보다 낮았습니다. [Opus 지표](claude-opus-5-5/metrics.json) · [Gemini 지표](gemini-3.8-flash/metrics.json)

## Prompt v3 대비 변화

아래 차이는 **v4 점수 − v3 점수**이며 점수는 %p, 시간은 초입니다. Sentiment Macro-F1은 같은 모델의 두 버전 중 하나 이상이 N/A여서 차이를 계산할 수 없습니다. [v3 비교 문서](../prompt_v3/comparison.md)

| 모델 | Sentiment 정확도 | Emotion Micro / Macro-F1 | Reader Response Micro / Macro-F1 | Aspect Set Micro / Macro-F1 | Aspect Category-only F1 | 7개당 평균 시간 |
|---|---:|---:|---:|---:|---:|---:|
| Claude Opus 5.5 | +2.38 | +2.00 / +4.73 | +3.79 / +2.45 | −3.04 / −2.86 | −3.82 | +1.87 |
| Gemini 3.8 Flash | +2.38 | −6.71 / −6.08 | −3.24 / −1.47 | −5.26 / −6.12 | −7.49 | +5.12 |
| GPT-6 Luna | 0.00 | −3.00 / −3.01 | −2.50 / −2.31 | +0.46 / +4.40 | −2.31 | +6.80 |
| GPT-6 Sol | +4.76 | +1.96 / −0.25 | −3.17 / −4.88 | −2.63 / −4.29 | −2.80 | +1.89 |

### v4에서 수정한 규칙별 결과

아래 건수는 모델 4개의 결과를 합산했습니다. 같은 리뷰에서 여러 모델이 낸 오류는 모델마다 각각 셉니다. [v4 개선 방안](../prompt_v3/prompt_v4_plan.md)

| 항목 | v3 → v4 | 관측된 변화 |
|---|---|---|
| Sentiment | `mixed` 누락 **10 → 6건** | 상반된 평가를 놓친 경우가 줄었고, 전체 정확도는 3개 모델에서 상승했습니다. |
| Emotion | 전체 FN **77 → 82건**. `Surprise` **13 → 10건**, `Empathy` **23 → 26건**, `Disappointment_Boredom` **9 → 12건** | Surprise 누락은 줄었고, 전체 감정 누락은 늘었습니다. |
| Aspect Category Set | `TOPIC_IDEA` FP **37 → 29건**, `SETTING_CONTEXT` FP **6 → 5건**, `PERSON_CHARACTER` FN **4 → 8건** | 주제·배경 오탐이 줄었고 인물 Category의 누락은 늘었습니다. 빈도 기준 F1은 네 모델에서 하락했습니다. |
| Reader Response | `COGNITIVE_RESPONSE` FP **32 → 27건**, `DISAGREEMENT` FN **8 → 8건** | 인지적 반응 오탐은 줄었고 Reader Response Micro-F1은 Opus에서 상승했습니다. |

v4는 네 모델에서 Sentiment 정확도가 유지되거나 상승했습니다. Aspect와 Reader Response는 모델별로 득실이 갈렸습니다. 이번에는 여러 규칙을 함께 바꿨으므로, 각 변화가 어느 규칙에서 비롯됐는지 확인하려면 해당 규칙만 바꾼 실행이 필요합니다.
