# ReadLoop | 리드루프

책을 읽다가 마음에 남은 부분을 기록하고, 그 기록을 바탕으로 다음에 읽을 책을 추천받는 앱입니다.

같은 책을 읽어도 어떤 장면을 좋아했는지는 사람마다 다릅니다. 리드루프에서는 책 한 권에 여러 번 감상을 남길 수 있습니다. 기록이 7개 모이면 AI가 공통으로 나타나는 관심사와 선호 요소를 정리합니다.

## 주요 기능

- **내 서재** — 책 제목, 저자, ISBN으로 검색하고 읽고 싶은 책, 읽는 중인 책, 완독한 책을 구분합니다.
- **독서 기록** — 읽은 날짜와 페이지, 별점, 감상을 저장합니다. 자유롭게 쓰거나 질문에 답하는 방식으로 작성할 수 있습니다.
- **독서 프로필** — 기록에서 드러난 선호·비선호 요소와 관심 주제를 확인합니다.
- **도서 추천** — 처음에는 관심 장르와 대출 통계를 활용하고, 분석 결과가 쌓이면 독서 취향과 가까운 책을 찾습니다.

## 데모 실행

Node.js 24.3 이상인 24 LTS 버전과 Git이 필요합니다. Windows PowerShell에서 아래 명령을 실행합니다.

```powershell
git clone --branch main_integrated --single-branch https://github.com/minerva810/readloop.git
cd readloop
npm.cmd ci
npm.cmd run web
```

로그인 화면에서 **데모로 먼저 둘러보기**를 누르면 됩니다. 데모에는 계정이나 API 키가 필요 없습니다. macOS와 Linux에서는 `npm.cmd` 대신 `npm`을 사용합니다.

| 화면 | 데모에서 확인할 내용 |
| --- | --- |
| 서재 | 『어린 왕자』와 『코스모스』의 완독 상태 |
| 독서 기록 | 『어린 왕자』 3편과 『코스모스』 4편. 첫 5편 아래에서 더보기를 누르면 나머지 2편이 표시됩니다. |
| 마이페이지 → 나의 독서 포트폴리오 | 7편을 한 번에 분석한 예시와 종합 취향 |
| 도서추천 | 『우리가 빛의 속도로 갈 수 없다면』 등 3권과 각 책을 추천한 이유 |

예를 들어 『어린 왕자』에서 여우가 약속을 기다리는 모습에, 『코스모스』에서 별빛이 지구에 도착하기까지 걸리는 시간에 관심을 보였습니다. 두 기록을 바탕으로 먼 행성에 사는 가족을 기다리는 이야기를 추천합니다.

데모의 분석과 추천은 [미리 작성한 예시](src/demo.ts)입니다. 체험 중 변경한 내용은 해당 기기나 브라우저에 저장됩니다.

### 휴대폰에서 실행

같은 네트워크에서 `npm.cmd run start:lan`을 실행하고 Expo SDK 58을 지원하는 Expo Go로 QR 코드를 엽니다. 외부에서 테스트할 때는 `npm.cmd start`로 개발용 터널을 열 수 있습니다. 테스트를 마치면 터미널에서 Ctrl+C로 종료합니다.

## 서비스 구조

```mermaid
flowchart TD
    A[Expo 앱] -->|로그인| B[Supabase Auth]
    A -->|기록 저장 및 분석 요청| C[Edge Functions]
    C --> D[(PostgreSQL)]
    D -->|대기 중인 작업| E[Python 워커]
    E -->|독서 기록 7편| F[FastAPI 분석 서버]
    F -->|임시 번호로 구분한 기록| H[OpenAI API · GPT-6 Luna]
    H -->|개별 요약 및 종합 취향| F
    E -->|독서 취향| G[도서 추천 모듈]
    F -->|분석 결과| E
    G -->|추천 도서와 이유| E
    E -->|결과 저장| D
    D -->|저장된 결과| C
    C --> A
```

실제 계정에서는 분석에 동의하고 새 기록 7개를 모은 뒤 분석을 요청합니다. Python 워커가 Supabase에서 작업을 가져와 처리하므로 휴대폰에서 직접 AI 모델을 실행할 필요가 없습니다. 워커가 꺼져 있으면 새 요청은 대기합니다.

독후감 분석은 기본적으로 OpenAI API를 사용합니다. 서버는 기록마다 임시 번호를 붙여 본문 또는 문답, 별점, 기존 취향 요약을 보냅니다. 응답을 검증한 뒤 원래 기록에 결과를 연결합니다. 실제 분석에는 API 사용료가 발생합니다.

추천 모듈은 서버에서 이미 읽은 책을 제외하고, 취향 정보와 도서 정보의 유사도를 비교해 후보를 고릅니다. 추천 순위를 다시 정하고 추천 이유를 쓰는 OpenAI 기능은 별도로 켤 수 있습니다. 저장소의 예시 설정에서는 이 추천 옵션을 꺼 두었습니다.

## 사용 기술

| 구분 | 기술 |
| --- | --- |
| 앱 | TypeScript, React Native, Expo SDK 58, Expo Router |
| 인증 및 데이터베이스 | Supabase Auth, PostgreSQL, Edge Functions |
| 독후감 분석 | Python, FastAPI, OpenAI API (`gpt-6-luna`) |
| 도서 추천 | Sentence Transformers, NumPy, pandas, OpenAI API 선택 사용 |

## 폴더 구성

```text
src/app/       홈, 서재, 독서 기록, 추천, 프로필 화면
src/components/  공통 UI
src/store.tsx  로그인 상태, 데이터 저장, 데모 처리
assets/        앱 아이콘과 일러스트
backend/       작업 처리, 독후감 분석 API, 도서 추천
supabase/      데이터베이스 SQL과 Edge Functions
tests/         독서 기록, 추천, 모델 입출력, DB 테스트
```

실제 로그인과 AI 기능을 연결하려면 [서버 설정 안내](backend/README.md)를 참고하세요. 

## 테스트

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
```

DB 테스트는 로컬에서 PGlite를 사용합니다. 
