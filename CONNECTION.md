# runs 형식 업데이트

최신 규격과 실행 방법은 [docs/RUNS-FORMAT.md](docs/RUNS-FORMAT.md)를 참고하세요. 부분 성공·집계 생략·개별 오류를 지원합니다. 아래는 이전 버전 기록입니다.

# 최신 버전 안내

2026-10-05: GitHub 모델 규격에 맞춘 7개 기록 모의 입출력 연결 버전입니다. 현재 사용법·배포 상태는 [docs/MODEL-BRIDGE.md](docs/MODEL-BRIDGE.md)를 먼저 읽어주세요. 아래는 이전 버전의 설명으로, 직접 LLM 호출 및 추천 기능 설정은 이번 버전에 적용되지 않습니다.

# ReadLoop 연결 상태

2026-09-29 기준 프로젝트 `gufyinfjwbhrepxioade`에 연결했습니다.

- `.env`에는 프로젝트 URL과 클라이언트 공개 키만 포함됩니다.
- `readloop` Edge Function 버전 1 배포 완료. 함수 내부에서 사용자 토큰을 검증합니다.
- 실제 서버에서 임시 계정 로그인, 데이터 조회, 프로필 저장/재조회, 계정 삭제 검증 완료. 테스트 계정은 남아 있지 않습니다.
- 인증 없는 요청과 잘못된 토큰은 차단됩니다.
- TypeScript 검사, 로컬 테스트 7개, 웹 빌드 통과.
- 실제 기기의 Expo Go 실행과 회원가입 확인 이메일 수신은 아직 검증하지 않았습니다.

## 남은 설정

Supabase Dashboard → Edge Functions → Secrets에 다음 값을 직접 등록합니다. 비밀 키를 앱 코드나 EXPO_PUBLIC 변수에 넣지 마세요.

- `KAKAO_REST_API_KEY`: 도서 검색
- `OPENAI_API_KEY`: AI 분석 및 추천
- `OPENAI_MODEL`: 사용할 AI 모델 ID
- `ALLOWED_ORIGIN`: 웹 배포 시 실제 웹 주소. 현재 기본값은 `http://localhost:8081`입니다. 네이티브 앱은 웹 Origin을 사용하지 않습니다.

카카오 및 AI 키를 등록하기 전에는 실제 도서 검색과 AI 분석/추천을 완료할 수 없습니다. 데모 모드는 예시 데이터를 사용합니다.

## 실행

Node.js 24 이상에서 이 폴더를 열고 `npm ci`, `npm start`를 실행합니다. 브라우저 개발 실행은 `npm run web`입니다.
로컬 웹 미리보기 서버는 실행 중일 때만 열립니다. 휴대폰의 localhost는 PC를 가리키지 않으므로 휴대폰에서는 Expo 개발 서버가 제공하는 주소를 사용하세요.


