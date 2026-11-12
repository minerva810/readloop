# runs 형식 업데이트

최신 규격과 실행 방법은 [docs/RUNS-FORMAT.md](docs/RUNS-FORMAT.md)를 참고하세요. 부분 성공·집계 생략·개별 오류를 지원합니다. 아래는 이전 버전 기록입니다.

# 최신 버전 안내

2026-10-05: GitHub 모델 규격에 맞춘 7개 기록 모의 입출력 연결 버전입니다. 현재 사용법·배포 상태는 [docs/MODEL-BRIDGE.md](docs/MODEL-BRIDGE.md)를 먼저 읽어주세요. 아래는 이전 버전의 설명으로, 직접 LLM 호출 및 추천 기능 설정은 이번 버전에 적용되지 않습니다.

# ReadLoop · 리드루프

첨부된 화면 시안의 종이색 배경, 세리프 제목, 책등 형태의 홈, 2열 서재, 독서 기록 카드를 반영한 Expo / React Native MVP 소스입니다. 주요 안내는 한국어로 구성했습니다.

## 바로 실행하기

Node.js 24 LTS와 npm을 설치한 컴퓨터에서 이 폴더를 열고 실행합니다.

```sh
npm ci
npm start
```

휴대폰의 Expo Go가 이 프로젝트의 **Expo SDK 57**을 지원하면 표시된 QR을 스캔합니다. 컴퓨터와 휴대폰은 같은 네트워크를 사용하세요. Expo Go 버전이 호환되지 않으면 SDK 57용 개발 빌드를 사용합니다. 별도로 브라우저에서 먼저 확인할 수도 있습니다.

```sh
npm run web
```

환경변수가 비어 있으면 로그인 화면의 **데모로 먼저 둘러보기**로 들어갑니다. 데모에서는 실제 계정을 만들지 않습니다. 도서 검색은 예시 도서 목록에서 동작하며, 요약·분석·추천은 명확히 표시된 모의 결과입니다. 기록과 프로필은 기기에 저장됩니다. 데모 표지는 코드로 만든 타이포그래피 디자인이고, 상용 도서 표지 이미지를 복제하지 않았습니다.

## 구현 범위

| 요구사항      | 구현                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------- |
| FR-01         | Supabase 이메일 가입·인증·로그인·로그아웃, 로그인 상태 복원, 네이티브 세션 보안 저장            |
| FR-02         | 서버를 통한 카카오 도서 검색, ISBN 기준 중복 방지, 책 상세·서재 추가                            |
| FR-03         | 날짜·본문·별점·페이지 입력, 기록 저장·조회·분석 전 수정·삭제, 진척도 재계산                     |
| FR-04 / FR-07 | 저장 후 별도 AI 요약·선호 장르 분석, 실패 안내·재시도, 분석 중 중복 요청 차단                   |
| FR-05         | 사용자별 이력과 분석 저장, 누적 취향·자주 읽는 장르 조회                                        |
| FR-06         | 서버에서 후보 축소 → LLM 선정 → 후보 ISBN·중복 검증 → 추천 이유 저장                            |
| 데이터 보호   | 사용자별 RLS, 서버 전용 변경 함수, 클라이언트에 비밀키 없음, 요청 제한, 데이터 초기화·회원 탈퇴 |

관리자 백오피스, 임베딩, 목표·게이미피케이션은 명세의 MVP 제외 범위에 맞춰 구현하지 않았습니다.

## 실제 서비스 연결

이 소스만으로 외부 계정이나 서버가 생성·배포되지는 않습니다. Supabase 프로젝트 URL/공개키, 카카오 키, AI API 키와 모델 설정이 필요합니다.

1. **새 Supabase 개발 프로젝트**를 준비합니다. SQL Editor에서 `supabase/schema.sql`을 한 번 실행합니다. 기존 운영 DB에 재실행하는 파일이 아닙니다.
2. Authentication에서 이메일 가입과 이메일 인증을 켜고 비밀번호 최소 길이를 8자 이상으로 설정합니다. 기본 메일 서비스의 제한을 확인하고 실제 서비스에는 SMTP 설정을 준비합니다. 가입 화면은 중복 계정 여부를 공개하지 않는 인증 서비스의 동작을 따릅니다.
3. 프로젝트 루트의 `.env.example`을 `.env`로 복사하고 다음 두 값을 입력합니다.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

4. `supabase/.env.example`의 서버용 설정을 Supabase Edge Function Secrets에 등록합니다. **OPENAI*API_KEY, KAKAO_REST_API_KEY, service_role 키를 EXPO_PUBLIC* 변수에 넣지 마세요.** `OPENAI_MODEL`에는 본인의 API 프로젝트에서 사용 가능한 JSON Schema 지원 모델 ID를 설정합니다.
5. Supabase CLI의 현재 `--help`를 확인한 뒤 프로젝트를 연결하고 `readloop` Edge Function을 배포합니다. 함수 소스는 `supabase/functions/readloop/index.ts`, 설정은 `supabase/config.toml`에 있습니다. `SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`는 호스팅된 함수 환경이 제공합니다.
6. 이 함수는 게이트웨이의 레거시 JWT 검증을 끄고, **모든 업무 요청에서 서버의 `auth.getUser(token)`으로 사용자 확인을 직접 수행**합니다. `verify_jwt = false` 설정과 인증 코드는 함께 유지해야 합니다.
7. 앱 개발 서버를 재시작합니다. 실제 계정으로 가입·인증·로그인한 뒤 도서 검색부터 검증합니다. 브라우저 테스트 주소가 바뀌면 서버의 `ALLOWED_ORIGIN`도 정확히 일치시킵니다. 모바일 네이티브 요청에는 브라우저 CORS 제한이 적용되지 않습니다.

서버는 독서 기록을 먼저 저장한 후 사용자가 요청할 때 분석합니다. 분석·추천 전 이용 동의가 필요하며, 이름과 이메일은 AI에 전달하지 않습니다. 나이대와 성별은 선택 입력이며 독후감에서 추정하지 않습니다.

## 도서 데이터와 추천

- 카카오 도서 검색에는 장르와 총 페이지 수가 없을 수 있어 `미분류` / `정보 없음`으로 표시합니다. 기록 화면에서 장르와 총 페이지 수를 직접 입력할 수 있습니다. 미분류를 실제 장르로 꾸며내지 않습니다.
- `catalog`에는 이용 권한이 확인된 도서 메타데이터를 관리자가 넣을 수 있습니다. 형태는 `docs/catalog.example.json`을 참고하세요. 예시 ISBN은 테스트용이므로 운영 DB에 넣으면 안 됩니다.
- 카탈로그가 부족하면 선택한 장르로 카카오를 검색해 후보를 확보합니다. 이 검색은 **전체 출판 도서 데이터셋을 구축하는 작업이 아닙니다.** 실제 서비스의 추천 품질을 높이려면 장르가 정리된 적법한 카탈로그를 확보해야 합니다.
- 최대 500개 카탈로그 항목과 보충 검색 결과를 대상으로, 이미 서재에 있는 책을 제외하고 관심 장르·독서 이력·설명 키워드로 점수를 매긴 뒤 최대 20권만 LLM에 전달합니다. 최대 3권을 반환하며 ISBN이 후보에 포함되는지, 중복인지 검증합니다.
- 선택된 나이대·성별은 서버 내부에서 같은 조건을 선택한 다른 독자의 긍정 평가 집계에만 사용합니다. 서로 다른 이용자가 5명 이상인 집계만 반영하고 개별 정보는 노출하지 않습니다. 초기 이용자가 적을 때는 장르·이력이 중심입니다.
- 추천은 저장된 기록·분석·프로필이 바뀌면 무효화됩니다. 추천 생성 중 정보가 바뀌어도 오래된 결과를 저장하지 않습니다.
- 도서 설명·표지의 저장, 노출, 재배포 허용 범위와 API 호출 한도는 출시 전에 제공자의 최신 조건을 확인해야 합니다. 이 코드는 해당 이용 권한이나 법률 검토 완료를 보장하지 않습니다.

## 데이터와 동시성

`profiles`, `library`, `reflections`, `recommendations`는 사용자 소유 데이터입니다. 클라이언트는 본인 데이터만 읽고 변경은 인증된 서버 함수에서 수행합니다. 기록의 `pending → processing → completed / failed` 상태와 분석별 식별자를 사용합니다. 실패하거나 2분 이상 멈춘 분석은 재시도할 수 있습니다.

분석 시작 후에는 기록 수정이 잠기며, 이후 감상은 새 기록으로 작성합니다. 삭제는 계속 가능합니다. 기록 삭제 시 해당 분석과 추천이 제거되고 진척도가 다시 계산됩니다. 오래된 분석 응답이 삭제된 기록을 되살릴 수 없습니다.

전체 데이터 삭제는 계정만 유지하고 서재·기록·분석·추천·프로필을 초기화합니다. 회원 탈퇴는 세션 종료 후 Auth 사용자를 삭제하고 외래키 연쇄 삭제로 연결 데이터를 지웁니다. 앱의 기기 임시 기록도 로그아웃·전체 삭제 시 지웁니다. 서비스 제공자의 백업 보존 정책은 별도입니다.

## 폴더 안내

```text
App.tsx                       화면과 하단 탭
src/ui.tsx                    색상·타이포그래피·공통 컴포넌트
src/domain.ts                 도메인 타입·입력 검증·통계
src/store.tsx                 데모/서버 상태 관리
src/client.ts                 Supabase 연결·세션 저장
src/demo.ts                   로컬 체험 데이터
supabase/schema.sql           테이블·RLS·원자적 변경 함수
supabase/functions/readloop/   검색·AI·추천·계정 삭제 서버
tests/                        도메인·DB·인증 경계 테스트
```

## 검증

```sh
npm run typecheck
npm test
npm run build:web
```

서버 함수 검증에는 Deno를 사용합니다.

```sh
deno check --config supabase/functions/readloop/deno.json supabase/functions/readloop/index.ts
deno test --allow-env --config supabase/functions/readloop/deno.json tests/edge_test.ts
```

DB 테스트는 PGlite의 실제 PostgreSQL 엔진에서 스키마를 적용하고 사용자 분리, 위조 변경 차단, 진척도, 분석 잠금, 오래된 응답 거부, 삭제 연쇄 동작을 검증합니다. Supabase 호스팅 환경에서의 통합 테스트를 대신하지 않습니다.

현재 검증 결과와 남은 확인 사항은 `docs/VERIFICATION.md`에 있습니다. Apple/Google 개발자 계정·앱 서명·스토어 심사와 실기기 테스트는 출시 단계에서 별도로 진행해야 합니다. 기본 앱 식별자 `com.readloop.app`도 본인 식별자로 바꿔주세요.

## 참고 문서

- [Expo 시작](https://docs.expo.dev/get-started/create-a-project/)
- [Expo 개발 빌드](https://docs.expo.dev/develop/development-builds/introduction/)
- [Supabase React Native Auth](https://supabase.com/docs/guides/auth/quickstarts/react-native)
- [Supabase 함수 인증](https://supabase.com/docs/guides/functions/auth)
- [카카오 도서 검색](https://developers.kakao.com/docs/latest/ko/daum-search/dev-guide#search-book)
- [OpenAI 구조화 출력](https://developers.openai.com/api/docs/guides/structured-outputs)


