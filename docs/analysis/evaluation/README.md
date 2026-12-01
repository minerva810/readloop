# 정량평가

저장된 모델 결과를 채점하며 LLM을 호출하지 않습니다. **Evidence는 필수 필드가 아니며 검증·채점·보고 지표에서 제외합니다.** Gold나 과거 예측에 Evidence가 남아 있어도 무시합니다. 원본 분석은 보고서에 그대로 보존합니다. `--no-evidence`는 더 이상 필요하지 않으며 기존 명령 호환용으로만 허용됩니다.

## 현재 테스트셋

**42개 리뷰 = 7개 × 6개 윈도우, 사용자 5명**입니다.

| 사용자 | 윈도우 | 리뷰 수 |
|---|---|---:|
| U0001 | W0001, W0002 | 14 |
| U0002 | W0001 | 7 |
| U0003 | W0001 | 7 |
| U0004 | W0001 | 7 |
| U0005 | W0001 | 7 |

입력은 `ai/analysis/data/test/input.jsonl`, 전체 42개 정답은 같은 폴더의 `gold.jsonl`입니다. 두 파일은 윈도우당 한 줄인 JSONL 6줄입니다. 같은 폴더의 `gold_no_evidence.jsonl`도 현재 입력과 42개 리뷰 ID가 모두 일치합니다. 입력·Gold ID가 일치해야 평가를 실행할 수 있습니다.

입력 윈도우는 `user_id`, `window_id`, `reviews[]`를 갖습니다. 각 리뷰에는 `review_id`, `review`, `rating`이 필요합니다. Gold는 `user_id`, `window_id`, `review_analyses[]` 구조이며 각 분석에는 다음 필드가 필요합니다.

- `review_id`, `sentiment`, `emotions`, `aspects`, `reader_responses`
- Aspect: `category`, `target`, `sentiment`
- Reader Response: `category`

없는 다중 라벨·Aspect는 `[]`로 표현합니다. Gold 본문·라벨을 모델 출력에 맞춰 자동 변경하지 않습니다.

## 평가 지표

| 평가 대상 | 지표 | 채점 기준 |
|---|---|---|
| Lv.1 Sentiment | Accuracy, Macro-F1 | positive/neutral/negative/mixed 중 정답 일치 |
| Lv.2 Emotion | Micro-F1, Macro-F1 | 8개 감정 라벨 집합 비교 |
| Lv.3 Aspect Category Set | Micro-F1, Macro-F1 | 리뷰별 중복 Category를 제거한 집합 비교 |
| Lv.3 Aspect Category-only | F1 | 리뷰별 Category 빈도 비교 |
| Lv.4 Reader Response | Micro-F1, Macro-F1 | 6개 반응 라벨 집합 비교 |

`Precision = TP/(TP+FP)`, `Recall = TP/(TP+FN)`, `F1 = 2TP/(2TP+FP+FN)`입니다. Micro-F1은 전체 리뷰의 TP/FP/FN을 합산해 계산하고, Macro-F1은 고정 Taxonomy의 클래스별 F1을 같은 비중으로 평균합니다. v2에서는 Sentiment 4개, Emotion 8개, Aspect Category 6개, Reader Response 6개입니다. 분모가 0이면 N/A(JSON null)이며 클래스 F1에 N/A가 있으면 Macro-F1도 N/A입니다. support와 원시 건수를 보존합니다.

Taxonomy v2가 기본입니다 (`--taxonomy-version 1`로 변경 가능). 실패·누락·스키마 오류 리뷰도 전체 평가에 포함하며, Sentiment는 오답으로, Gold의 다중 라벨 항목은 각 지표의 집계 방식에 따라 FN으로 셉니다. Emotion, Aspect Category Set, Reader Response는 같은 리뷰의 중복 라벨을 제거합니다. 양쪽이 모두 빈 배열이면 TP를 더하지 않습니다. Enum, 필수 분류 필드·타입, ID 검증은 유지합니다.

### Aspect 계산식과 해석

두 Aspect 지표는 Category만 비교합니다. Target과 대상별 Sentiment는 매칭 진단에서 확인할 수 있습니다.

- **Category Set** (`aspect_category_set`)은 같은 리뷰에서 Category의 존재 여부를 한 번씩 셉니다. 예측과 정답의 Category 집합에서 공통 항목은 TP, 예측에만 있으면 FP, 정답에만 있으면 FN입니다. 전체 Micro-F1과 Taxonomy의 Category별 F1을 평균한 Macro-F1을 기록합니다.
- **Category-only** (`aspect_category_only`)는 같은 리뷰에서 같은 Category가 여러 번 나오면 횟수만큼 셉니다. Category별 TP는 Gold와 Prediction 빈도의 최솟값이고, 초과 예측은 FP, 부족한 예측은 FN입니다. 모든 리뷰의 TP/FP/FN을 합산해 F1을 계산합니다.

예를 들어 한 리뷰의 Gold에 `EVENT_EXAMPLE`이 2건, 예측에 1건이면 Category Set의 TP/FN은 **1/0**, Category-only의 TP/FN은 **1/1**입니다. 전자는 Category를 발견했는지, 후자는 그 Category의 항목 수까지 맞혔는지 보여줍니다. 과거 보고서의 Target 기반 F1은 해당 보고서의 채점 기준으로 해석합니다.

### Aspect Target 매칭 진단

같은 리뷰 안에서 다음 조건을 충족하는 Target 쌍을 매칭 후보로 만듭니다.

1. `exact`는 Unicode NFC 정규화, 앞뒤 공백 제거, 연속 공백을 한 칸으로 통일한 뒤의 문자열 일치입니다.
2. `synonym`은 검수자가 승인한 동의어 쌍입니다.
3. `semantic`은 검수자가 의미적으로 동등하다고 승인한 쌍입니다.

후보 쌍이 여러 조건을 충족하면 `exact`, `synonym`, `semantic` 순으로 매칭 유형을 기록합니다. 정규화는 규칙 파일의 Target에도 적용하며 원본 표기는 진단에 보존합니다. 검수 규칙은 Gold → Prediction 방향이며 사용자·윈도우·리뷰 ID가 모두 같을 때만 적용됩니다. 임베딩, 유사도 임계값, LLM 판정 없이 후보를 결정합니다.

후보 그래프에서 Hungarian 알고리즘으로 최대 가중치 1:1 배정을 구합니다. 전체 매칭 쌍 수 → Category와 Sentiment가 모두 일치하는 쌍 수 → Category 일치 쌍 수 → `exact` 쌍 수 순서로 최대화합니다. 리뷰의 최대 쌍 수에 1을 더한 값을 `B`라 할 때, 후보 가중치는 `B³ + B² × Joint일치 + B × Category일치 + Exact일치`입니다. 후보가 아닌 칸과 크기를 맞추기 위한 빈 칸은 가중치 0으로 배정 후 버립니다. 남은 동률은 정규화 Target, 원본 Target, Category, Sentiment 순으로 정렬한 배열에서 결정적으로 처리합니다. `target_matches`의 인덱스는 각 실행의 원본 배열을 가리킵니다.

선택적으로 `--target-matches reviewed.json`을 전달해 미매칭 표현을 검토할 수 있습니다. 규칙 파일은 진단 쌍에만 적용되며 Category 점수는 Category 값으로 계산합니다.

```json
[{"user_id":"U0001","window_id":"W0001","review_id":"R0001","gold":"문장","prediction":"문체","kind":"synonym","reviewer":"검수자"}]
```

`kind`는 `synonym` 또는 `semantic`입니다.

### 실행 통계와 정성 평가

출력 유효율은 검증을 통과한 리뷰 수를 전체 입력 리뷰 수로 나눕니다. 출력 유효율과 시간은 분류 점수와 별도로 기록합니다.

배치 최상위 `latency_seconds`만 배치 시간으로 사용합니다. `time_seconds`는 측정된 배치만 총시간·평균에 포함하고 측정·기대 배치 수를 기록합니다. 리뷰별 시간의 합을 배치 시간으로 대체하지 않습니다. 평균 초/7개는 시간이 존재하는 7개짜리 배치로 계산합니다.

`preferred_elements`, `disliked_elements`, `preferred_themes`, `summary`는 보존하지만 자동 채점하지 않습니다. 원문과 추출을 사람이 비교하여 단순 주제 언급의 선호 오인, 작품 내 부정적 사건의 사용자 비선호 오인을 검토합니다.

## 실행

현재 입력의 6개 윈도우로 새 예측을 생성하세요. 평가 키는 `(user_id, window_id, review_id)`이며 입력·Gold·예측의 키를 정확히 유지해야 합니다. 서로 다른 사용자의 같은 리뷰 ID는 구분합니다. 과거 R001 형식 예측 파일을 재사용할 필요는 없습니다.

예측 배치는 `user_id`, `window_id`, `review_results[]`를 가지며 각 결과는 `review_id`, `status`, `analysis`를 포함합니다. `analysis.review_id`도 외부 ID와 같아야 합니다. 배치 실패 상태여도 개별 리뷰의 `status == "ok"`이면 채점합니다.

프로젝트 루트에서 실행합니다. 아래 `test_42_no_evidence.jsonl`은 새 예측 경로 예시입니다.

```cmd
python -m ai.analysis.evaluation.evaluate --input ai/analysis/data/test/input.jsonl --gold ai/analysis/data/test/gold.jsonl --predictions ai/analysis/runs/qwen3-8b/test_42_no_evidence.jsonl --model qwen3:8b --output docs/analysis/evaluation/reports/qwen-no-evidence
```

4개 모델 비교는 `--predictions`에 파일 4개, `--model`에 같은 순서의 실제 모델 태그 4개를 전달합니다. 출력 스키마·프롬프트 변경으로 fingerprint가 달라지면 이전 윈도우는 `--resume`에서도 재생성됩니다.

## 결과물과 검증

- `metrics.json`: 분류 지표, 클래스별 TP/FP/FN·support, 평가 리뷰·실패 수, 시간, metadata, 데이터·매칭 파일 SHA256, 원본 분석, 리뷰별 `aspect_matching` 진단. Evidence 점수는 없습니다.
- `review_errors.csv`: 모델·사용자·윈도우·리뷰 ID와 분류·출력 오류. Evidence 오류 열은 없습니다.
- `aspect_matches.csv`: 리뷰별 Gold·Prediction Target 원문, 매칭 유형, Category·Sentiment 일치 여부. 미매칭은 해당 Target만 채운 행으로 기록하며 중복 Target도 건별로 남깁니다.
- `summary.md`: 모델별 분류 지표 비교표, 실행 통계, 선호 추출 정성 검토 자료.

현재 기준 크기는 42개이며 다른 크기는 `preliminary=true`로 기록합니다. 점수 분모는 항상 실제 입력 리뷰 수입니다. 과거 예측 ID 불일치·누락 결과는 현재 모델 성능 결과가 아닙니다.

```cmd
python -m unittest ai.analysis.evaluation.test_evaluation -v
```

소수점 차이만으로 모델 우위를 일반화하지 말고 클래스별 support와 리뷰별 오류를 함께 확인하세요.
