# ReadLoop 독후감 분석 모델 평가 — MVP README

> **목적:** 같은 Gold Answer로 4개 LLM의 독후감 분석 품질과 출력 안정성을 비교한다. 이 문서는 **평가 코드 구현 명세**이며, 실행 가능한 코드 자체는 아니다.

## 1. 평가 범위

| 항목 | 내용 |
|---|---|
| 모델 | `llama3.1:8b`, `qwen3:8b`, `gemma3:12b`, `gemma4:e4b` (실제 사용한 태그 별도 기록) |
| 방식 | LLM-only, Zero-shot, 동일 프롬프트·설정 원칙 |
| 데이터 | 리뷰 **35개 = 7개 × 5세트** (현재는 1세트부터 테스트) |
| 입력 | `review_id`, `review`, `rating` |
| Taxonomy | Sentiment 4종 / Emotion 8종 / Aspect Category 6종 / Reader Response 6종 |
| 제외 | 모델 학습, 추천 품질, 사용자 프로필 평가, 요약문 자동 채점 |

**평가 준비:** Gold Answer는 모델 출력과 독립적으로 검수해야 한다. 현재 파일에는 입력–Gold의 리뷰 ID 표기 차이(`R001` vs `R0001`), 주석·후행 쉼표 등 JSON 오류, Reader Response 명칭 불일치 가능성이 있어 먼저 수정한다. `INSIGHT_LEARNING`과 현 Taxonomy의 `COGNITIVE_RESPONSE`를 자동으로 동일시하지 않는다.

## 2. 데이터 형식

### 입력 (`input.jsonl`)

```json
{"user_id":"U0001","window_id":"W0001","reviews":[{"review_id":"R001","rating":3.5,"review":"싱클레어가 자신의 내면을 찾아가는 과정이 인상 깊었다."}]}
```

실제 데이터는 `reviews` 배열에 7개씩 포함한다. **JSONL = 한 줄에 배치 객체 1개**이며, 5세트면 5줄이다.

### Gold (`gold.jsonl`)

```json
{"user_id":"U0001","window_id":"W0001","review_analyses":[{"review_id":"R001","sentiment":"positive","emotions":[],"aspects":[{"category":"PERSON_CHARACTER","target":"싱클레어의 내면 탐색 과정","sentiment":"positive","evidence":"싱클레어가 자신의 내면을 찾아가는 과정이 인상 깊었다."}],"reader_responses":[]}]}
```

위 예시는 **스키마 예시**이며 라벨의 최종 확정본을 의미하지 않는다. 실제 Gold는 리뷰 7개에 대해 작성한다. 필수 필드: `review_id`, `sentiment`, `emotions`, `aspects`, `reader_responses`. 없는 항목은 빈 배열 `[]`로 표현한다. `aspects`는 `category`, `target`, `sentiment`, `evidence`를 갖고, `reader_responses`는 `category`, `evidence`를 갖는다.

### 모델 예측

현재 실행 파일은 배치 객체 내부의 `review_results[]`에 각 리뷰의 `review_id`, `status`, `analysis`, `latency_seconds`를 저장한다. 평가 코드는 `status == "ok"`일 때 `analysis`를 꺼내 Gold의 `review_analyses[]`와 같은 내부 구조로 변환한다. 배치 최상위 `status`가 실패여도 **정상 반환된 개별 리뷰는 유지**한다.

`preferred_elements`, `disliked_elements`, `preferred_themes`, `summary`는 보존하되 **1차 정량 평가에서는 제외**한다. 선호·비선호 추출은 대표적인 성공·실패 사례를 수작업으로 비교하는 **정성 평가**로 처리한다. 누락된 `preference`를 `unclear`로 자동 치환하지 않는다.

## 3. 핵심 평가 지표 (6개)

기본 수식:

\[
P=\frac{TP}{TP+FP},\qquad R=\frac{TP}{TP+FN},\qquad F1=\frac{2TP}{2TP+FP+FN}
\]

| 지표 | 계산 방법 | 해석 |
|---|---|---|
| **① Sentiment Macro F1** | `positive/neutral/negative/mixed` 클래스별 F1의 평균 | 전체 책 평가를 클래스 간 균형 있게 구분하는가 |
| **② Emotion Micro F1** | 리뷰 × 8개 감정 라벨의 TP/FP/FN 전체 합산 | 감정을 과잉·누락 없이 추출하는가 |
| **③ Aspect F1** | **Target 일치 + Category 일치**를 TP로 하는 추출 F1 | 어떤 요소를 언급했는지 정확히 찾고 분류하는가 |
| **④ Aspect Sentiment Accuracy** | 1:1 매칭된 Target 중 `sentiment` 일치 수 ÷ 매칭된 Target 수 | 올바르게 찾은 요소를 어떻게 평가했는지 맞히는가 |
| **⑤ Reader Response Micro F1** | 리뷰 × 6개 반응 라벨의 TP/FP/FN 전체 합산 | 독자의 인지·개인적 반응을 추출하는가 |
| **⑥ JSON Valid Rate** | 스키마가 유효한 리뷰 결과 수 ÷ 전체 평가 리뷰 수 | 서비스에 사용할 수 있는 구조화 출력을 안정적으로 생성하는가 |

- **Macro F1:** `mean(F1_per_class)`. 네 감성 클래스를 고정해 계산하고, 정답의 클래스별 건수(support)를 함께 기록한다.
- **Micro F1:** `2ΣTP/(2ΣTP+ΣFP+ΣFN)`. 같은 리뷰에 동일 라벨이 반복되면 중복을 제거하여 채점한다.
- **Aspect F1:** 전체 Gold Aspect 수를 `G`, 전체 예측 Aspect 수를 `P`, **Target과 Category가 모두 맞는 1:1 쌍**을 `C`라 할 때 `2C/(G+P)`로 계산한다. Target은 맞지만 Category가 틀리면 정답 쌍으로 세지 않는다.
- **Aspect Sentiment Accuracy:** Category가 틀리더라도 **Target 자체가 매칭된 쌍**에서 Sentiment를 채점한다(오류 원인 분리). 매칭된 쌍이 없으면 `N/A`로 기록한다. 따라서 Aspect F1과 **반드시 함께** 해석한다.
- **JSON Valid Rate:** JSON 파싱, 필수 필드·타입, Taxonomy 허용값 및 리뷰 ID 일치 여부를 검사한다. **Evidence의 원문 포함 여부**도 함께 검증하되, 별도의 핵심 점수는 만들지 않는다. `valid_count / 35`를 기본으로 보고하며 7개 배치의 전부 성공 여부는 로그로 남긴다.

## 4. 공통 채점 규칙

1. **ID:** 입력·Gold·예측의 `review_id`를 정확히 일치시킨다. `R001`/`R0001`은 자동 보정하지 않고 데이터에서 수정한다.
2. **Aspect 1:1 매칭:** 같은 리뷰 안에서만 Target을 매칭한다. 완전 일치 → 사전 검수한 동의어 → **사람이 검수한 의미 일치** 순서로 처리한다. 하나의 예측을 여러 Gold에 매칭하지 않는다. Category/Sentiment는 **Target 매칭의 판단 근거로 사용하지 않는다**.
3. **출력 실패:** 실패·누락 리뷰를 평가에서 제외하지 않는다. 해당 리뷰의 Gold 감정·반응·Aspect는 FN으로 처리하며 Sentiment는 오답으로 처리한다. 잘못된 JSON 또는 Taxonomy 위반은 유효율 실패로 기록한다.
4. **빈 라벨:** Gold와 예측의 Emotion/Reader Response가 모두 `[]`면 TP를 추가하지 않는다. 별도 공집합 일치율은 계산하지 않는다.
5. **집계:** 7개 배치마다 F1을 구해 평균하지 말고 **전체 35개를 합산하여** 지표를 계산한다. 0으로 나누는 경우 `N/A`로 표기하고 원시 건수를 보존한다.
6. **평가 일관성:** 모든 모델에 동일한 Gold, Taxonomy 버전, Target 매칭 기준 및 실패 처리 규칙을 사용한다.

### 정성 평가: 선호·비선호

`preferred_elements`, `disliked_elements`, `preferred_themes`를 Gold 리뷰 내용과 함께 확인한다. **주제를 단순 언급한 경우를 선호로 추정하거나, 작품 속 부정적 사건을 사용자 비선호로 판단한 오류**를 대표 사례로 기록한다. 이번 MVP에서는 Preference F1을 계산하지 않는다.

## 5. 구현 및 실행

최소 구조:

```text
ai/analysis/evaluation/
├── README.md
├── evaluate.py       # 로딩·검증·ID/Aspect 매칭·평가 실행
├── metrics.py        # F1/Accuracy 계산
└── reports/          # 모델별 평가 결과
```

**권장 CLI 형태 (구현 후 실행 가능):**

```bash
python evaluate.py \
  --input data/input.jsonl \
  --gold data/gold.jsonl \
  --predictions data/llama3.1.jsonl \
  --model llama3.1-8b \
  --output reports/llama3.1
```

나머지 모델에도 동일하게 실행한다. 지연 시간은 모델 결과의 `latency_seconds`를 별도로 기록하며, **평균 배치 시간(초/7개)**을 부가 지표로 제시한다. 개별 리뷰 처리 시간의 합이 실제 배치 총시간과 같다고 가정하지 않는다.

## 6. 결과물 및 발표 표

필수 결과물:

- `metrics.json`: 6개 점수, TP/FP/FN 및 support, 평가 리뷰 수, 실패 수, 모델 태그·설정
- `review_errors.csv`: 리뷰별 주요 오답과 출력 오류
- `summary.md`: 모델 비교표, 평균 배치 시간, 선호 추출 정성 사례

| 지표 | Llama 3.1 8B | Qwen3 8B | Gemma 3 12B | Gemma 4 E4B |
|---|---:|---:|---:|---:|
| Sentiment Macro F1 | — | — | — | — |
| Emotion Micro F1 | — | — | — | — |
| Aspect F1 (Target + Category) | — | — | — | — |
| Aspect Sentiment Accuracy | — | — | — | — |
| Reader Response Micro F1 | — | — | — | — |
| JSON Valid Rate (%) | — | — | — | — |
| **부가: 평균 배치 시간 (초)** | — | — | — | — |

**최소 완료 조건:** 35개 리뷰의 중복·누락 검증, 6개 지표 산출, Aspect 1:1 매칭, 오류 로그, 4개 모델 비교표 생성. 현재 7개 리뷰만 준비된 경우에는 동일 구조로 예비 실행하고 데이터 수를 명시한다.

> **해석 주의:** MVP 예비 평가셋이므로 소수점 차이로 모델 우위를 일반화하지 않는다. 리뷰별 근거 오류와 클래스별 support를 함께 확인하고, 사용자 취향 분석에 중요한 Aspect 성능을 우선 고려한다.
