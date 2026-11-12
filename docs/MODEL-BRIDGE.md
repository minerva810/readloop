# GitHub 모델 입출력 연결 — 2026-10-05

## 확인한 원본

- https://github.com/minerva810/readloop/tree/ai_analysis
- `ai/analysis/schemas/input_schema.py`, `output_schema.py`, `taxonomy_v1.py`, `analyzer.py`
- 해당 브랜치 ZIP을 로그인된 GitHub에서 읽었습니다. 모델 설치, 추론, 유료 AI API 호출은 하지 않았습니다.
- `ai_recommend`에는 README, CSV 데이터와 NPY 임베딩만 있습니다. 추천 API 입출력은 확인되지 않아 실제 추천 요청은 비활성화했습니다. 기존 기기 내 데모 추천만 유지합니다.

## 사용 순서

1. 앱에 회원가입·로그인합니다. 데모 모드는 실제 DB를 사용하지 않습니다.
2. Search → 책 제목·저자로 직접 등록 → 내 서재에 저장.
3. 책 상세에서 독서 기록 7개를 작성합니다. 한 책에 7개를 작성해도 됩니다.
4. Home → 분석 보기 → 기록 분석 및 결과 저장에 동의.
5. 새 기록 7개로 입출력 확인을 누릅니다.
6. 결과와 입력·출력 JSON을 확인합니다. 서버 결과 다시 불러오기로 DB에 저장된 결과를 재조회합니다.

## 데이터 흐름과 계약

`save-reflection`은 원문을 `reflections`에 저장합니다. `analyze-window`는 로그인된 사용자 ID로만 기록을 조회하고, 아직 처리되지 않은 기록을 날짜·ID 순으로 7개 선택합니다. `model_runs.input` 저장 후 모의 어댑터를 호출하고, 출력 검증 후 `model_runs.output`과 7개 기록의 결과를 한 트랜잭션으로 저장합니다. 저장 성공 후 앱에 반환합니다.

입력: `user_id`, `window_id`, 정확히 7개 `reviews`. 각 기록은 `review_id`, `title`, `author`, `page_range: {start,end}`, `date`, `rating`, `review`, 선택적으로 `user_id`, `book_id`를 포함합니다. 기존 시작 페이지 0은 첫 페이지 1로 변환합니다. 끝 페이지가 0이면 기록 수정을 요청합니다. 원문을 자르거나 자동 요약하지 않습니다.

출력: `user_id`, `window_id`, 정확히 7개 `review_analyses`, `preference_profile`. 기록별 결과는 `review_id`, `sentiment`, `emotions`, `aspects`, `reader_responses`입니다. 취향 프로필은 `preferred_aspects`, `disliked_aspects`, `preferred_topics`, `preferred_emotions`, `summary`입니다.

모의 결과는 감성 `neutral`, 세부 분류는 빈 배열입니다. 실제 취향을 추론한 것처럼 보이지 않도록 앱에 MOCK을 표시합니다. 실행 상태·모드·시각은 모델 출력 외부의 실행 정보에 저장해 Python의 엄격한 필드 검증과 호환됩니다. JSONL 처리 시 입력/출력 JSON 객체 하나를 한 줄로 직렬화하면 됩니다. 실행 도구의 `metadata`, `llm_calls` 같은 평가 로그 형식을 서비스 출력과 혼동하지 않습니다.

모델 입력 창의 책·별점 메타데이터는 오케스트레이터 형식입니다. 원본 모델의 실제 개별 추론에는 `{review: 본문}`만 전달합니다. 미래 모델 연결 시에도 이 경계를 유지해야 합니다. 현재는 외부 전송이 전혀 없습니다.

## 저장과 보안

- `model_runs`: 사용자, 입력 JSON, 출력 JSON, 실행 상태, mock 모드, 시각.
- 앱에는 프로젝트 URL과 공개 키만 포함. 서버 전용 키는 Supabase 런타임에서 사용합니다.
- Edge Function 내부에서 사용자 토큰을 검증합니다. 클라이언트가 준 사용자 ID를 신뢰하지 않습니다.
- RLS는 본인의 실행 이력 읽기만 허용합니다. 모델 저장 함수는 서버 역할만 실행 가능합니다.
- 중복 분석, 다른 사용자 결과, 잘못된 ID·분류·원문 근거를 거부합니다.
- 실패 시 원문은 보존하고 재시도를 허용합니다. 2분 이상 중단된 처리는 재요청 시 복구합니다.
- 원문 삭제 시 해당 묶음의 복사 입력·출력을 삭제합니다. 전체 데이터 삭제와 회원 탈퇴에도 적용됩니다.
- 현재 취향 프로필은 각 7개 묶음의 결과입니다. 이전 프로필과 장기 통합하는 기능은 원본 모델에도 없으며 이 버전에서도 추론하지 않습니다.

## 배포

현재 연결된 `gufyinfjwbhrepxioade` 프로젝트는 DB 변경과 `readloop` 함수 버전 2 배포가 완료됐습니다. SQL을 다시 실행할 필요가 없습니다.

새 프로젝트는 `supabase/schema.sql` → `supabase/model-bridge.sql` → `supabase/model-erasure.sql` 순서로 적용합니다. 함수의 `../../../src/model-contract.ts` 의존성도 함께 배포해야 합니다.

`src/model-contract.ts`의 `mockModel`이 모델 경계입니다. 실제 서버 연결은 이 호출을 대체하고 기존 출력 검증·소유권·저장 트랜잭션을 유지하도록 구현해야 합니다. 현재는 실제 모델 서버 주소 설정만으로 전환되는 버전이 아닙니다.

## 검증

- TypeScript 검사 및 Expo 웹 빌드 성공.
- Node 테스트 6개, Deno 서버 테스트 3개 통과.
- 실제 Supabase에서 임시 로그인, 직접 도서 등록, 원문 7개 저장, 모의 출력 수신, DB 재조회 일치, 중복 요청 거부, 원문 삭제 시 복사 데이터 삭제, 회원 탈퇴 확인.
- 실제 저장 JSON을 저장소 원본 Python `AnalysisInput` 및 `AnalysisOutput`에 넣어 검증 통과.
- 테스트 계정과 테스트 실행 이력이 모두 삭제된 것을 DB 조회로 확인.
- 보안 검사: 새로운 경고 없음. 기존 catalog/request_limits는 서버 전용이라 클라이언트 정책이 없다는 INFO 2건만 있습니다. 참고: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- 실제 휴대폰과 최신 브라우저 화면의 시각 검증은 미완료. 앱 내 브라우저의 localhost 연결 실패가 있었으며 로컬 서버 HTTP 응답 자체는 200으로 확인했습니다.

## 로컬 실행

Node.js 24 이상에서 이 프로젝트 폴더를 열고 `npm ci` 후 `npm run web` 또는 `npm start`를 실행합니다. `.env`는 공개 연결 정보만 담고 있습니다. 로그인된 실제 DB 테스트에는 데모 버튼 대신 계정 로그인을 사용하세요.
