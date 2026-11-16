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

입력은 `ai/analysis/data/test/input.jsonl`, 전체 42개 정답은 같은 폴더의 `gold.jsonl`입니다. 두 파일은 윈도우당 한 줄인 JSONL 6줄입니다. Evidence가 없는 Gold도 지원합니다. 현재 `gold_no_evidence.jsonl`에는 `U0004/W0001/R0007`이 누락되어 있으므로, 입력과 ID를 일치시킨 뒤 사용해야 합니다. 평가 코드는 누락된 Gold를 임의로 채우지 않습니다.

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
| Lv.3 Aspect Category | F1 | 1:1 Target 매칭 후 Category 일치 |
| Lv.3 Aspect Sentiment | Accuracy | 매칭된 Target의 Sentiment 일치 |
| Lv.4 Reader Response | Micro-F1, Macro-F1 | 6개 반응 라벨 집합 비교 |
| Schema | Valid Output Rate | 유효 리뷰 결과 수 / 전체 평가 리뷰 수 |
| Time | 초 | 측정 배치 총시간·평균, 리뷰별 시간 |

`Precision = TP/(TP+FP)`, `Recall = TP/(TP+FN)`, `F1 = 2TP/(2TP+FP+FN)`입니다. 전체 42개 리뷰의 건수를 합산하며 윈도우별 F1을 평균하지 않습니다. Micro-F1은 전체 TP/FP/FN으로 계산하고 Macro-F1은 고정 클래스별 F1의 평균입니다. Sentiment 4개, Emotion 8개, Reader Response 6개 클래스를 고정합니다. 분모가 0이면 N/A(JSON null)이며 클래스 F1에 N/A가 있으면 Macro-F1도 N/A입니다. support와 원시 건수를 보존합니다.

Taxonomy v2가 기본입니다 (`--taxonomy-version 1`로 변경 가능). 실패·누락·스키마 오류 리뷰도 전체 평가에 포함하며 Gold 감정·반응·Aspect는 FN, Sentiment는 오답으로 셉니다. Emotion·Reader Response 중복 라벨은 리뷰별로 제거하고 양쪽 모두 빈 배열이어도 TP를 더하지 않습니다. Schema 분모는 현재 42이며 Evidence 유무·내용은 유효율에 영향을 주지 않습니다. Enum, 필수 분류 필드·타입, ID 검증은 유지합니다.

### Aspect 매칭

같은 리뷰에서 정확 일치 → 검수한 동의어 → 사람이 검수한 의미 일치 순으로 Target을 1:1 매칭합니다. Category·Sentiment는 매칭 판단에 사용하지 않습니다. Gold 수 G, 예측 수 P, Target과 Category가 모두 맞는 쌍 C에 대해 `Aspect F1 = 2C/(G+P)`입니다. Category가 달라도 Target이 매칭되면 Sentiment Accuracy를 채점하며 매칭 쌍이 없으면 N/A입니다.

선택적으로 `--target-matches reviewed.json`을 전달합니다. 모든 모델에 같은 파일을 사용하며 자동 유사도 매칭은 하지 않습니다.

```json
[{"user_id":"U0001","window_id":"W0001","review_id":"R0001","gold":"문장","prediction":"문체","kind":"synonym","reviewer":"검수자"}]
```

`kind`는 `synonym` 또는 `semantic`입니다.

### 시간과 정성 평가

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

- `metrics.json`: 분류 지표, 클래스별 TP/FP/FN·support, 평가 리뷰·실패 수, 시간, metadata, 데이터·매칭 파일 SHA256, 원본 분석. Evidence 점수는 없습니다.
- `review_errors.csv`: 모델·사용자·윈도우·리뷰 ID와 분류·출력 오류. Evidence 오류 열은 없습니다.
- `summary.md`: 모델별 분류 지표 비교표, 시간, 선호 추출 정성 검토 자료. Evidence 지표 행은 없습니다.

현재 기준 크기는 42개이며 다른 크기는 `preliminary=true`로 기록합니다. 점수 분모는 항상 실제 입력 리뷰 수입니다. 과거 예측 ID 불일치·누락 결과는 현재 모델 성능 결과가 아닙니다.

```cmd
python -m unittest ai.analysis.evaluation.test_evaluation -v
```

소수점 차이만으로 모델 우위를 일반화하지 말고 클래스별 support와 리뷰별 오류를 함께 확인하세요.
