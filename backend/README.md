# 실제 서비스 연결하기

앱의 데모만 실행하려면 이 과정은 생략해도 됩니다. 아래 경로는 저장소 최상위 폴더 기준입니다.

## 1. 앱과 Supabase 연결

`.env.example`을 같은 위치에 `.env`로 복사하고 Supabase 프로젝트 URL과 앱용 공개 키를 입력합니다. 앱에 포함되는 `EXPO_PUBLIC_` 변수에는 서버 키, 워커 토큰, OpenAI 키를 넣지 않습니다. 설정을 바꾸면 Expo를 다시 시작합니다.

팀의 기존 서버를 사용하는 경우 담당자에게 접속 설정을 받아 사용하세요. 아래 SQL 적용과 함수 배포는 **새 프로젝트를 처음 구성할 때만** 필요합니다.

## 2. 새 데이터베이스 구성

Supabase에서 이메일 로그인을 활성화합니다. [DB 통합 테스트](../tests/ai-jobs.test.ts)와 같은 순서로 `supabase/`의 SQL을 적용합니다.

1. `schema.sql`
2. `model-bridge.sql`
3. `model-erasure.sql`
4. `runs-format.sql`
5. `ai-integration.sql`
6. `ai-mutations.sql`
7. `worker-access.sql`
8. `delete-book.sql`
9. `recommendation-retention.sql`
10. `worker-gateway.sql`

**주의** — `reset-app-data.sql`은 앱 데이터를 지우는 초기화 테스트에 쓰입니다. 설치 순서에 포함하지 마세요.

Supabase CLI로 대상 프로젝트에 연결한 뒤 다음 함수를 배포합니다.

```sh
supabase functions deploy readloop
supabase functions deploy readloop-worker --no-verify-jwt
```

`readloop`은 요청한 사용자 계정을 검증합니다. `readloop-worker`는 전용 토큰을 검증합니다. 토큰은 팀에서 발급받아 사용합니다. 신규 발급 시 임의의 32바이트를 소문자 16진수 64자로 만들고 그 문자열의 SHA-256 해시만 DB의 `ai_worker_credentials.token_hash`에 등록합니다. 원문은 워커 환경변수에만 보관합니다.

웹 앱의 허용 주소와 선택 사항인 카카오 도서 검색 키는 [함수 설정 예시](../supabase/.env.example)를 참고해 Supabase의 함수 비밀 설정에 등록합니다.

## 3. 도서 데이터 준비

도서 검색과 추천에는 팀에서 이용 권한을 확인한 데이터가 필요합니다. 메타데이터 행과 임베딩 배열의 순서가 일치해야 합니다.

```text
backend/data/processed/books_with_description_final.csv
backend/data/embeddings/book_metadata.csv
backend/data/embeddings/book_embeddings.npy
```

Python 환경 설치 후 `backend/prepare_data.py`를 실행하면 데이터 검증 결과와 `backend/data/catalog-import.json`이 생성됩니다. 새 DB에는 이 파일의 각 객체를 `public.catalog`에 ISBN 기준으로 등록합니다. 파일 생성만으로 원격 DB에 반영되지는 않습니다.

## 4. Windows에서 워커 실행

Python 3.11 이상을 설치하고 `py` 명령을 확인합니다. 기본 분석 설정은 OpenAI API를 사용하므로 Ollama를 설치할 필요가 없습니다.

1. `backend\setup.cmd`를 실행해 가상환경과 패키지를 설치합니다.
2. `backend/.env.example`을 `backend/.env`로 복사하고 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `READLOOP_WORKER_TOKEN`, `OPENAI_API_KEY`를 설정합니다. 이미 추천용 키가 있다면 분석 모델에 접근할 수 있는지 확인한 뒤 같은 키를 사용해도 됩니다.
3. 새 DB를 사용하는 경우 `backend\.venv\Scripts\python.exe backend\prepare_data.py`로 앞 단계의 도서 데이터를 준비합니다.
4. `start-backend.cmd`를 실행합니다. `Analysis API ready: chat_completions gpt-6-luna`가 표시되고 워커가 준비될 때까지 기다립니다.
5. 별도 터미널에서 Expo 앱을 실행하고 실제 계정으로 로그인합니다.

로컬 분석 API는 `http://127.0.0.1:8000/health`에서 상태를 확인할 수 있습니다. 워커를 중복으로 실행하면 두 번째 프로세스는 종료됩니다.

## 5. 분석과 추천 설정

| 서버 환경변수 | 역할 |
| --- | --- |
| `READLOOP_CONFIG` | 분석 서버가 읽을 설정 파일입니다. 기본값은 `ai/analysis/configs/openai.json`입니다. |
| `OPENAI_API_KEY` | 기본 분석 모델 호출에 필요합니다. 서버의 `backend/.env`에만 입력합니다. |
| `READLOOP_USE_OPENAI` | 추천 후보의 순위와 추천 이유 생성에만 적용합니다. `0`으로 설정해도 기본 독후감 분석은 OpenAI를 호출합니다. |
| `OPENAI_RERANK_MODEL` | 추천 순위를 정하는 모델입니다. 예시 설정은 `gpt-4o-mini`입니다. |

분석 설정이나 키를 변경한 뒤에는 서버를 다시 시작합니다. `/health`에서 제공자와 모델명을 확인할 수 있습니다. 이 상태 조회는 유료 모델을 호출하지 않으므로 키의 유효성까지 확인하려면 실제 분석 요청이 필요합니다.

분석만 따로 점검할 때는 `backend/start-analysis-api.cmd`를 사용합니다. 일반 실행 시에는 `start-backend.cmd` 하나만 실행하세요. OpenAI를 호출하면 사용료가 발생합니다. 키나 로그를 이슈와 커밋에 붙여 넣지 마세요.
