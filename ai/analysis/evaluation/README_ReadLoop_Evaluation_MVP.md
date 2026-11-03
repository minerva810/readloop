# ReadLoop 독후감 분석 모델 평가 — MVP

같은 Gold로 `llama3.1:8b`, `qwen3:8b`, `gemma3:12b`, `gemma4:e4b`의 분석 품질과 출력 안정성을 비교합니다. 실제 모델 태그·설정을 기록하고 모든 모델에 같은 입력, 프롬프트·설정 원칙, Taxonomy 버전과 Target 매칭 규칙을 적용합니다.

## 데이터와 출력

현재 테스트셋은 **42개 리뷰 = 7개 × 6개 윈도우, 사용자 5명**입니다. U0001은 W0001·W0002의 14개 리뷰, U0002~U0005는 각각 W0001의 7개 리뷰입니다.

입력은 `ai/analysis/data/test/input.jsonl`, 전체 42개 정답은 같은 폴더의 `gold.jsonl`입니다. 한 줄에 윈도우 하나인 JSONL 6줄입니다. 입력은 `reviews[]`, Gold는 `review_analyses[]`, 예측은 `review_results[]`를 사용합니다. `(user_id, window_id, review_id)`는 정확히 일치해야 합니다. Evidence 없는 Gold도 지원하지만 현재 `gold_no_evidence.jsonl`에는 `U0004/W0001/R0007`이 누락되어 있어 먼저 ID 일치가 필요합니다.

**Evidence는 출력·검증·정량평가에서 제외합니다.** 특별한 CLI 옵션 없이 Evidence 없는 Gold·예측을 평가합니다. 과거 데이터에 해당 필드가 남아 있어도 채점하지 않으며 원본만 보존합니다. 필수 분류 필드, Enum 및 ID 검증은 유지합니다.

## Level별 평가

| 평가 대상 | 지표 |
|---|---|
| Lv.1 Sentiment | Accuracy, Macro-F1 |
| Lv.2 Emotion | Micro-F1, Macro-F1 |
| Lv.3 Aspect Category | Target 1:1 매칭 후 Category 일치 F1 |
| Lv.3 Aspect Sentiment | 매칭된 Target의 Sentiment Accuracy |
| Lv.4 Reader Response | Micro-F1, Macro-F1 |
| Schema | Valid Output Rate |
| Time | 초 |

전체 42개 리뷰의 TP/FP/FN을 합산하며 윈도우별 F1을 평균하지 않습니다. Macro-F1은 고정 Taxonomy의 클래스별 F1 평균입니다. 분모가 0이면 N/A로 기록하고 클래스별 support·원시 건수를 보존합니다. Emotion·Reader Response 라벨은 리뷰별 중복을 제거합니다.

Aspect는 같은 리뷰에서 정확 일치 → 검수 동의어 → 검수 의미 일치 순으로 Target을 1:1 매칭합니다. Category·Sentiment는 매칭 판단에 사용하지 않습니다. Target과 Category가 모두 맞는 쌍으로 F1을 계산하고 Target이 매칭된 쌍으로 Sentiment Accuracy를 계산합니다.

실패·누락·스키마 오류 리뷰도 전체 분모에 포함하며 Gold 감정·반응·Aspect는 FN, Sentiment는 오답입니다. Schema는 유효 리뷰 수 / 전체 리뷰 수(현재 42)이며 Evidence 유무·내용은 영향을 주지 않습니다. 배치 실패여도 개별 성공 결과는 유지합니다.

시간은 배치 최상위 `latency_seconds`를 사용하며 리뷰 시간의 합으로 대체하지 않습니다. 측정 배치 수를 함께 보고합니다. 선호·비선호·주제·요약은 자동 채점하지 않고 원문과 추출을 사람이 비교합니다.

## 실행과 보고

현재 입력으로 같은 ID의 새 예측을 생성합니다. 출력 스키마·프롬프트 변경으로 fingerprint가 달라지면 이전 결과는 `--resume`에서도 재생성됩니다. 현재 기준 크기는 42개이며 실제 점수 분모는 입력 리뷰 수입니다.

실행 명령, 수식, 데이터 계약과 검수 매칭 파일은 [평가 README](README.md)를 참조하세요. 결과는 `metrics.json`, `review_errors.csv`, `summary.md`이며 Evidence 지표·오류 열은 생성하지 않습니다. 4개 모델 예측 파일을 함께 전달하면 비교표가 생성됩니다.
