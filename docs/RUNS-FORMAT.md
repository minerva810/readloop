# runs v2 입출력 연결

2026-10-05. 이 문서가 이전 MODEL-BRIDGE.md의 출력 설명을 대체합니다.

## 기준 파일

GitHub `ai_analysis` 브랜치의 `ai/analysis/run.py`, `scripts/01_analysis.py` 및 다음 실제 결과를 기준으로 구현했습니다.

- `runs/llama3.1-8b-input-example-001.jsonl`
- `runs/qwen3-8b-input-example-001.jsonl`

두 원본 모두 6개 성공, 1개 오류, `profile_status: skipped`입니다. 원본 JSONL을 테스트 fixture로 보존했으며 임의로 오류를 보정하지 않았습니다.

## 앱에서 사용하기

1. 실제 DB 연결은 계정 로그인 후 이용합니다. 기기 내 데모도 같은 출력 형식을 지원합니다.
2. 도서를 선택하거나 Search에서 제목·저자로 직접 등록합니다.
3. 독서 기록 7개를 저장하고 Home → 분석 보기로 이동합니다.
4. 이용 동의를 켜고 모의 실행 상황을 선택합니다.
5. 새 기록 7개로 입출력 확인을 누릅니다.
6. 성공·실패 수, 개별 오류, 집계 상태, 원본 JSON을 확인합니다.
7. 실패 또는 부분 완료 묶음은 상황을 바꿔 '이 묶음 다시 처리'할 수 있습니다. 원문을 수정하거나 다른 묶음에서 처리한 기록은 재처리하지 않습니다.

재처리는 같은 묶음 전체를 다시 처리하고 해당 실행 행의 최신 결과를 교체합니다. 모든 재시도 이력을 별도로 보존하는 기능은 없습니다. 전송 자체가 실패하면 기존 개별 성공 분석은 유지합니다.

## 입력

기존과 동일한 `{user_id, window_id, reviews:[정확히 7개]}`입니다. `reviews`에는 `review_id`, `title`, `author`, `page_range`, `date`, `rating`, `review`와 선택적 소유자·도서 ID가 들어갑니다. DB가 로그인한 사용자의 기록만 선택해 입력을 구성합니다. `window` 메타데이터와 실제 개별 모델의 `{review: 본문}` 입력은 구분합니다.

## 출력

`model_runs.output`에는 JSONL 한 줄에 해당하는 전체 실행 객체를 저장합니다.

```json
{
  "user_id": "사용자 ID",
  "window_id": "실행 ID",
  "metadata": {"format_version": 2},
  "status": "error",
  "review_results": [
    {"review_id": "기록 ID", "status": "ok", "analysis": {"review_id": "기록 ID", "sentiment": "neutral", "emotions": [], "aspects": [], "reader_responses": []}, "latency_seconds": 0},
    {"review_id": "다른 기록 ID", "status": "error", "error": {"type": "MockReviewError", "message": "모의 오류"}, "latency_seconds": 0}
  ],
  "profile_status": "skipped",
  "latency_seconds": 0,
  "llm_calls": []
}
```

위는 구조를 설명하기 위한 축약 예시입니다. 실행 시 `review_results`는 7개이며 완전한 예시는 `runs-partial.example.json`에 있습니다.

- `review_results[].status=ok`: `analysis`를 저장하고 표시합니다.
- `review_results[].status=error`: `error.type/message`를 저장합니다. 성공한 다른 기록은 보존합니다.
- `profile_status=skipped`: 취향 집계를 생략합니다. `output` 키 자체가 없습니다.
- `profile_status=error`: `profile_error`가 있으며 `output`은 없습니다. 개별 분석 성공은 유지합니다.
- `profile_status=ok`: 최종 서비스 결과가 내부 `output`에 있습니다.
- 설정 실패 시 `setup_error`와 7개 개별 오류가 있습니다. 개별 실행 시간은 설정 실패 원본처럼 생략 가능합니다.
- `metadata`와 `llm_calls`는 그대로 보존하며 앱이 가짜 토큰 사용량·추론 로그를 만들지 않습니다. 모의 실행의 `llm_calls`는 빈 배열, `metadata.mock`은 true입니다. Python 실행 버전이나 해시를 가짜로 채우지 않습니다.

DB 바깥쪽 상태는 앱 처리 상태입니다: `completed`=전체 실행 성공, `partial`=일부 결과는 있으나 기록/집계 오류 존재, `failed`=전체 오류 또는 전송 실패, `processing`=진행 중. 실제 모델의 `status: ok/error`는 저장된 실행 JSON 내부에 그대로 남습니다.

이전 서비스 출력만 저장된 DB 행은 앱에서 읽기 호환 처리를 하며 원본을 덮어쓰지 않습니다. 새 실행 결과에 존재하지 않는 취향 프로필을 만들어 넣지 않습니다.

## 지원하는 모의 상황

| 선택 | 개별 결과 | 집계 | 내부 output |
|---|---|---|---|
| 7개 성공 · 집계 생략 | 성공 7 | skipped | 없음 |
| 6개 성공 · 1개 실패 | 성공 6, 실패 1 | skipped | 없음 |
| 전체 성공 · 집계 포함 | 성공 7 | ok | 있음 |
| 개별 성공 · 집계 실패 | 성공 7 | error | 없음 |
| 설정 실패 · 전체 오류 | 실패 7 | skipped | 없음 |

실제 모델은 실행하지 않습니다. 성공 결과의 neutral·빈 분류 배열도 연결 검증용입니다. 다른 사람의 원본 runs 분석 내용을 사용자의 새 독후감 분석으로 돌려주지 않습니다.

## 서버와 배포

- 기존 Supabase 프로젝트에 `support_runs_v2_results` 적용, `readloop` 함수 버전 3 배포 완료.
- 앱 호출: `analyze-window` + 선택적 `scenario`, `retry_id`.
- 인증 토큰으로 소유자를 검증하고, 원문 입력을 DB에 저장한 다음 모의 결과를 검증·저장합니다. 앱은 DB 저장이 완료된 실행 객체를 받습니다.
- 저장 함수는 서버 역할만 실행 가능. 입력·결과 ID, 중복, 원문 근거, 집계·전체 상태의 일관성을 검사합니다.
- 새 프로젝트 설치 순서: `schema.sql` → `model-bridge.sql` → `model-erasure.sql` → `runs-format.sql`. 기존 연결 프로젝트에 다시 실행하지 마세요.
- 실제 모델 전환 시 `mockRun` 호출을 교체하고 `validateRunOutput`과 DB 저장을 유지합니다. 실행 파일 업로드 UI 및 임의 클라이언트 분석 결과 저장 API는 제공하지 않습니다.

## 검증 결과

- 원본 Llama/Qwen runs 파일을 수정 없이 검증 통과.
- Node 테스트 8개, Deno 테스트 3개, TypeScript 검사, Expo 웹 빌드 통과.
- 실제 Supabase에서 모든 모의 상태, 부분 성공 보존, 집계 오류, 재처리, DB 재조회, 원문 삭제 및 회원 탈퇴 검증 완료.
- 테스트 계정과 실행 이력이 남지 않았음을 확인했습니다.
- 보안 검사 신규 경고 없음. 기존 서버 전용 테이블의 정책 없음 INFO 2건만 유지: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- 실제 휴대폰 및 최신 화면의 브라우저 시각 검증은 별도로 필요합니다.

Node.js 24 이상에서 `npm ci`, `npm start`로 Expo 개발 서버를 시작하거나 `npm run web`으로 웹 버전을 실행합니다.
