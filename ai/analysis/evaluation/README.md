# 정량평가

저장된 모델 결과를 채점하며 LLM을 호출하지 않습니다. 프로젝트 루트에서 실행합니다.

```powershell
python -m ai.analysis.evaluation.evaluate --input data/input.jsonl --gold data/gold.jsonl --predictions data/llama.jsonl --model llama3.1-8b --output ai/analysis/evaluation/reports/llama
```

4개 모델 비교는 `--predictions`에 파일 4개, `--model`에 같은 순서로 이름 4개를 전달합니다. 출력 폴더에 `metrics.json`, `review_errors.csv`, `summary.md`가 생성됩니다. 모델명은 실제 태그를 지정하세요. 실행 파일의 metadata와 데이터 SHA256을 보존합니다.

입력/Gold는 한 줄에 배치 객체 하나인 엄격한 JSONL이어야 합니다. ID와 배치가 정확히 같아야 하며 중복은 거부합니다. 현재 `data/test` 파일에는 문법 오류 및 `INSIGHT_LEARNING` 등 검수할 라벨이 있어 그대로 평가할 수 없습니다. Gold 라벨을 모델 출력에 맞춰 자동 변경하지 않습니다.

Taxonomy v2가 기본입니다 (`--taxonomy-version 1`로 변경 가능). 실패, 누락, 스키마 오류는 해당 리뷰의 예측 전체를 실패로 처리합니다. Emotion/Reader Response는 중복 제거 후 전체 리뷰를 합산합니다. Sentiment는 고정 4클래스이며 분모가 0인 클래스가 있으면 Macro F1도 N/A(null)로 남기고 클래스별 원시 건수를 제공합니다. Evidence가 원문에 없는 경우는 별도 오류로 기록하며 스키마 유효율과 구분합니다. 비평가 필드와 원본 analysis는 metrics에 보존됩니다.

Target은 정확 일치부터 1:1 매칭합니다. 선택적으로 `--target-matches reviewed.json`을 전달하면 사람이 검수한 동의어, 의미 일치 순으로 추가 매칭합니다. Category와 Sentiment는 매칭에 사용하지 않습니다. 파일 형식:

```json
[{"user_id":"U0001","window_id":"W0001","review_id":"R001","gold":"문장","prediction":"문체","kind":"synonym","reviewer":"검수자"}]
```

`kind`는 `synonym` 또는 `semantic`입니다. 모든 모델에 동일한 파일을 적용하세요. 임의 유사도나 자동 의미 매칭은 하지 않습니다.

배치 최상위 `latency_seconds`만 실제 배치 시간으로 사용하며 리뷰 시간은 별도 보존합니다. 7개짜리 배치의 시간이 있는 경우만 평균을 제공합니다. 35개 이외에는 예비 평가로 명시합니다. 선호/비선호는 자동 채점하지 않고 summary에 원문과 추출을 함께 제공하여 수작업 검토하도록 합니다.

```powershell
python -m unittest ai.analysis.evaluation.test_evaluation -v
```
