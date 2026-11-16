# 분석 버전 관리

분석 계약의 주요 변경을 기록합니다. 아래 버전은 문서상 변경 이력이며,
설정 파일의 `version`은 taxonomy 선택용 정수 `1` 또는 `2`입니다.

| 버전 | 분류 체계 | 이전 버전 대비 변경 |
| --- | --- | --- |
| ver.1 | taxonomy1 | 초기 감성·감정·평가 요소·독자 반응 분류. 근거 `evidence` 추출 사용 |
| ver.2 | taxonomy2 | 평가 요소 범주를 9개에서 6개로 정리하고 독자 반응 라벨 일부 변경. evidence 추출 유지 |
| ver.2.1 | taxonomy2 + no_evidence | taxonomy2를 유지하면서 evidence 필드·추출·원문 일치 검증 제거. CLI와 REST API에 공통 적용 |

## ver.1 → ver.2: taxonomy 변경

[taxonomy1](../ai/analysis/schemas/taxonomy_v1.py)과
[taxonomy2](../ai/analysis/schemas/taxonomy_v2.py)의 차이입니다.

- 감성 4개와 감정 8개 라벨은 동일합니다.
- 평가 요소의 `TOPIC_IDEA`, `PERSON_CHARACTER`, `EVENT_EXAMPLE`, `ARGUMENT_INFORMATION`, `SETTING_CONTEXT`는 유지합니다.
- 기존 `STYLE_EXPRESSION`, `AUTHOR_INTENT`, `STRUCTURE_PACING`, `DIFFICULTY` 대신 `AUTHOR_STYLE`을 사용해 평가 요소를 총 6개로 정리합니다. 구버전 결과를 자동 변환하는 규칙은 아닙니다.
- 독자 반응의 `INSIGHT_LEARNING`을 `COGNITIVE_RESPONSE`로 변경하고 나머지 5개 범주는 유지합니다.
- taxonomy가 다른 결과는 같은 라벨 체계로 간주해 직접 비교하지 않습니다.

## ver.2 → ver.2.1: no_evidence

- `aspects`: `{category, target, sentiment, evidence}` → `{category, target, sentiment}`
- `reader_responses`: `{category, evidence}` → `{category}`
- 선호·비선호 요소: `{element, evidence}` → `{element}`
- 선호 주제: `{theme, evidence}` → `{theme}`
- 근거 구절 추출과 원문 부분 문자열 일치 검증을 제거합니다. Enum·타입·필수 필드·리뷰 ID 검증은 유지합니다.
- 평가 보고서에서 evidence 관련 지표를 제외합니다. 이전 보고서는 당시 결과로 보존합니다.
- 현재 스키마는 추가 필드를 거부하므로 evidence가 있는 구버전 결과를 그대로 재사용할 수 없습니다.

## 현재 적용 범위

현재 생성 스키마는 taxonomy1을 선택해도 evidence를 출력하지 않습니다.
즉 `version: 1`이 과거 ver.1의 evidence 출력을 복구하는 옵션은 아닙니다.
REST API는 taxonomy2만 허용하며 현재 계약은 ver.2.1입니다.
`/v1` URL, OpenAPI 앱 버전 `1.0.0`, `taxonomy_version: 2`는 서로 다른 버전 식별자입니다.
현재 응답에는 별도의 `2.1` 계약 버전 필드가 없으므로 백엔드에서 배포 이력과 함께 관리합니다.

연동 계약은 [Backend mapping](Backend_mapping.md)을 참고하세요.

## 입력 계약 확장: 독후감 작성 / Q&A 답변

- 분석 입력에 `input_type: "review" | "qna"`를 추가합니다. 기본값은 기존 독후감 방식인 `review`입니다.
- Q&A 입력은 저장된 질문·유형과 사용자 답변을 구조화해 전달하고, 답변만 분석 대상으로 사용합니다.
- 두 입력을 혼합한 7개 기록으로 누적 프로필을 생성할 수 있습니다. Q&A 답변 3개 묶음이 기록 하나입니다.
- 응답에 입력 경로 `input_type`을 기록합니다. taxonomy2·no_evidence 및 분석 결과의 필드 구조는 유지합니다.
- 이 확장은 taxonomy 번호 변경이 아니므로 설정과 응답의 `taxonomy_version`은 계속 `2`입니다.
