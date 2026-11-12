# ReadLoop AI·Expo·Supabase 통합 기록

기준: 2026-10-24. 분석 저장소 `minerva810/readloop`, `analysis_api`, 확인한 HEAD `7425d0fb12b529388d6193c6cced9a73d978d578`. 추천 코드는 사용자가 제공한 `Backend용` 폴더를 기준으로 통합했다. 원본 다운로드 폴더는 수정하지 않았다.

## 실행 구조

```mermaid
flowchart LR
  E[Expo 앱] -->|로그인 후 요청| F[readloop Edge Function]
  F --> D[(Supabase DB)]
  D -->|대기 작업| G[readloop-worker 인증 게이트웨이]
  G <-->|전용 토큰·작업 임대| W[이 PC의 Python worker]
  W --> A[분석 FastAPI → Ollama Qwen3 8B]
  W --> R[초기 추천 또는 임베딩 후보 검색]
  R --> S[유사도 순위 · 유료 LLM 꺼짐]
  A --> W
  S --> W
  W -->|검증된 결과| G
  G --> D
  D -->|내 결과만 조회| F
  F --> E
```

앱은 Supabase에만 요청한다. 분석 API는 `127.0.0.1:8000`, Ollama는 `127.0.0.1:11434`에서 실행한다. 이 PC를 인터넷에 직접 공개하거나 공유기 포트를 열 필요가 없다. PC가 꺼지면 요청은 DB에 대기한다. 운영 배포 때에는 같은 worker를 상시 실행되는 서버로 옮긴다.

## 분석 모델 입출력

과거 `runs` JSONL은 데모·과거 이력 읽기에만 유지한다. 실제 연결은 최신 브랜치의 `POST /v1/profiles/generate`이며 두 형식을 혼용하지 않는다.

입력에는 정확히 7개 독후감을 전달한다. 실제 사용자 UUID는 API의 소유자 검증용이며, upstream의 WindowAnalyzer가 실제 LLM에 전달하는 본문에는 독후감 ID·원문·별점·기존 프로필 요약만 들어간다. 이름·이메일·나이·성별·책 제목·저자·페이지는 분석 LLM 입력에 넣지 않는다.

```json
{
  "user_id": "사용자 UUID",
  "reviews": [
    {"review_id": "기록 UUID", "book_id": "ISBN", "review": "독후감 원문", "rating": 4}
  ],
  "existing_profile": {"user_id": "동일 사용자 UUID", "summary": "기존 누적 취향"}
}
```

위 예시는 항목 구조만 나타낸 것이며 실제 `reviews`는 반드시 7개다. 처음에는 `existing_profile`이 `null`이다. `window_id`, 제목, 날짜, 페이지 등 과거 runs 필드는 REST 입력에 추가하지 않는다.

응답은 다음 필드를 그대로 `ai_jobs.output`에 저장한다.

| 필드 | 역할 |
|---|---|
| `user_id` | 사용자 확인 |
| `review_analyses[7]` | 입력 순서대로 `review_id`, `book_id`, `analysis` |
| `analysis` | sentiment, emotions, aspects, reader_responses, preferred_elements, disliked_elements, preferred_themes, summary |
| `batch_summary` | 이번 7개의 preferred_aspects, disliked_aspects, preferred_topics, preferred_emotions, summary |
| `profile` | `{user_id, summary}` 형태의 누적 프로필 |
| `metadata` | provider=ollama, model, taxonomy_version=2 |

`contracts.py`는 v2 분류 값, 소유자, 기록 순서, 도서 ID, 요약, 근거의 원문 포함 여부를 검증한다. 잘못된 응답은 7개 전체를 실패 처리하고 부분 성공으로 저장하지 않는다. 실패 시 자동으로 모델을 재호출하지 않는다. DB 저장 통신 실패만 같은 결과로 재시도한다.

## 추천 모델 입출력

서버 입력은 `age_group`, `preferred_genres`, `reading_genres`, `read_books`, `batches`다. 성별은 제공된 추천 알고리즘에 대응 기능이 없어 점수에 쓰지 않는다. 연령·성별을 독후감에서 추정하지 않는다.

- 초기 추천: 원본 `initial_recommendation.py`의 장르별 배분, 연령대 일치, 대출량·순위 정렬을 사용한다. 서재의 ISBN·정규화 제목을 먼저 제외한다. 연령·장르 미입력도 처리하며 지원하지 않는 나이를 임의의 나이로 바꾸지 않는다.
- 취향 추천: 성공한 `batch_summary`의 구체적인 배열을 누적해 `preferred_topics`, `preferred_elements`, `disliked_elements`, `preferred_categories`로 연결한다. 자연어 누적 요약을 임의의 키워드로 변환하지 않는다.
- 임베딩: 제공 코드의 `sentence-transformers/paraphrase-multilingual-mpnet-base-v2`로 사용자 취향을 인코딩한다. 제공된 768차원 도서 벡터와 비교하고 부정 요소 패널티·분류 가산점·읽은 책 제외를 적용한다.
- 후보 50권 → 상위 20권 → 최대 9권. `READLOOP_USE_OPENAI=0`이면 실제 검색 점수 순서를 사용하며 추천 이유에도 LLM을 사용했다고 표시하지 않는다.
- `READLOOP_RECOMMENDER_MODE=score`로 바꾸면 임베딩 없이 초기 추천만 사용한다. 현재 PC는 `embedding`, 유료 재순위화는 `0`으로 구성했다.

표준 출력은 `{items:[{isbn,reason,source,score}],mode}`다. DB는 ISBN을 실제 catalog와 대조한 뒤 앱에 필요한 `{book,reason,source}`로 저장한다. 모델이 도서를 만들어 내거나, 읽은 도서·중복 ISBN이 들어가면 저장하지 않는다. 추천 도중 서재·프로필이 변경되면 이전 추천은 거부하고 다시 요청하게 한다.

벡터의 행 수·인덱스·수치 유효성·차원은 검증했다. 원래 도서 벡터를 생성한 모델 리비전·프롬프트·정규화 과정은 제공 파일에 명시돼 있지 않아 동일성을 증명한 것은 아니다. 추천 품질 평가는 별도로 필요하다.

## DB

| 테이블 | 저장 내용 |
|---|---|
| 기존 profiles/library/reflections | 계정별 설정, 서재, 원문 기록 |
| catalog | 1,205권의 서지 정보와 source_metadata |
| ai_jobs | 작업 종류·상태·입력·검증된 원본 출력·만료되는 처리 임대 |
| ai_profiles | 누적 자연어 profile, 성공한 batch_summary 목록 |
| recommendations | 앱이 표시할 도서 정보·추천 이유·출처 |
| ai_worker_credentials | 서버 연결 토큰의 SHA-256 해시·만료일·활성 상태 |
| model_runs | 기존 모의 실행 이력, 신규 실제 분석에는 사용하지 않음 |

새 작업은 queued → running → succeeded/failed로 진행한다. 같은 사용자·종류는 한 번에 한 작업만 활성화된다. 분석 요청을 반복 눌러도 기존 대기 요청을 반환한다. worker가 중단되면 10분 임대가 만료되고 사용자의 재요청으로 복구한다. 처리 토큰이 다른 늦은 응답은 거부한다.

RLS와 권한 제한으로 앱이 직접 다른 사람의 데이터나 worker 작업을 읽을 수 없다. 앱의 읽기·쓰기 요청은 인증한 사용자를 Edge Function이 확인한다. worker 토큰은 로그인용 토큰이 아니며 작업 받기·완료·연결 확인만 허용한다. SQL worker RPC는 service_role만 실행하며, 전용 Edge 게이트웨이가 토큰을 확인한다.

원본 기록 삭제 시 파생된 누적 취향과 관련 작업 입력·출력을 모두 지우고, 남은 실제 분석 기록은 다시 분석할 수 있도록 초기화한다. 한 기록의 영향이 후속 누적 프로필에 남는 일을 막기 위한 처리다. 분석 동의 철회도 새 AI 파생 데이터와 진행 작업을 삭제한다. 탈퇴는 소유 데이터가 FK cascade로 삭제된다. 이전 모의 이력은 별도로 표시되며 실제 취향에 합치지 않는다.

## 도서 데이터

1,205개의 고유 ISBN, metadata 1,205행, float32 임베딩 `(1205,768)`을 확인했다. 원본 파일 SHA-256은 `backend/data/audit.json`에 기록했다. 책 소개 출처 표시는 `existing` 422, `api` 727, `api_empty` 56이다. 제공 폴더에는 이 문자열이 가리키는 API·저작권 조건 문서가 없다.

DB에는 제목·저자·ISBN·출판사·발행연도·분류 및 추천용 통계·출처 표시를 넣었다. 책 소개·표지의 공개 표시 조건을 확인하지 못해 DB의 description/thumbnail은 비워 두었다. 원본 CSV의 소개와 이미지는 로컬 원본에 보존했다. 총 페이지 수는 제공되지 않아 `null`이며 사용자가 독서 기록에서 입력할 수 있다. Kakao 키가 없더라도 저장된 도서를 검색할 수 있다.

## 통합 과정의 변경

- 추천 모듈의 상대 경로·ISBN 문자열 처리와 초기 추천의 읽은 책 제외를 수정했다.
- 비어 있던 추천 서비스 연결을 실제 초기 추천/임베딩 검색/재순위화 모듈로 연결했다.
- 앱의 실제 로그인 모드에서 모의 결과를 만드는 코드를 제거하고 비동기 작업 상태·자동 새로고침을 추가했다. 데모는 기존 모의 기능을 유지한다.
- 첫 실제 Qwen3 실행이 `element=AUTHOR_STYLE` 같은 분류 코드를 반환해 upstream 검증에 실패했다. 검증은 유지하고, ElementPreference의 설명과 WindowAnalyzer의 한국어 예시를 보완했다. API 응답 필드와 타입은 바꾸지 않았다.
- Ollama의 `think` 설정을 `READLOOP_OLLAMA_THINK`로 명시할 수 있게 했다. 실행 파일은 `0`을 지정한다. upstream 기본 동작은 환경변수를 지정하지 않을 때 유지된다.
- GitHub 원격 저장소에는 변경을 올리지 않았다. 위 수정은 제공한 통합 폴더에만 있다.

## 재현·검증

- TypeScript 검사, Node 테스트 9개, Python 통합 테스트 4개, upstream API 테스트 9개 통과.
- 실제 데이터 기반 초기 추천 9권, 서재 제외, 미입력 연령 처리 확인.
- 실제 임베딩 모델 로드(768차원), 유효한 유사도 점수로 추천 9권 확인.
- 실제 Qwen3 한 번 호출로 합성 독후감 7개의 결과 생성 확인. 성공한 직접 시험은 약 58초였다.
- 실제 Supabase 시험 계정에서 원문 7개 저장 → worker → 분석 API → Qwen3 → 분석 7개·누적 프로필 저장 → 임베딩 추천 9권 저장까지 확인했다. 테스트 입력은 직접 만든 합성 기록이며 사용자의 실제 독후감을 사용하지 않았다.
- 시험 계정·기록은 검증 후 제거했다. 로그인한 실제 사용자에 대한 휴대폰 조작 시험은 별도로 수행해야 한다.

분석 품질·권장 도서 적합도를 보장하는 성능 평가 결과는 아니다. 짧은 합성 입력의 연결 검증이며 긴 독후감에는 upstream의 컨텍스트·출력 한도 조정이 필요할 수 있다.

## 독후감 분석 실패 수정 (2026-10-24)

실제 사용자 입력 7개에서 원문과 다른 evidence를 생성하여 전체 분석이 거절되는 문제를 재현했다. 기존 8,192토큰 컨텍스트에서는 입력과 출력의 합이 한도를 넘어 context shift도 발생했다. 컨텍스트를 16,384, 출력 한도를 6,144토큰으로 늘리고, 짧은 연속 원문 인용·근거 없는 항목 제외·간결한 요약을 명시했다. 원문 일치 검사와 기존 입출력 형식은 유지했다. 실패했던 동일한 입력의 수정 후 직접 시험에서 7개 모두 검증을 통과했다(약 142초, 입력 4,928/출력 3,982토큰). 이 결과가 모든 길이의 독후감에 대한 성공을 보장하지는 않는다.

근거 불일치와 출력 미완료 오류를 구분해 앱에 안내한다. 오류 로그에는 독후감이나 생성된 인용문을 남기지 않는다. API 테스트 10개와 백엔드 통합 테스트 5개를 통과했다. 실행 중인 서버는 수정한 설정을 적용하려면 다시 시작해야 한다.

이 PC에서는 서버를 재시작한 뒤 기존 실패 작업을 정상 대기열로 다시 요청했고, 실제 사용자 독후감 7개의 분석 결과와 누적 취향 1건이 Supabase에 저장된 것을 확인했다. 디버깅용으로 복사한 독후감 입력 파일은 삭제했다.

## 새 환경 구성과 자격정보

현재 프로젝트에는 변경을 이미 적용했다. 새 DB에서는 기존 SQL을 `schema.sql` → `model-bridge.sql` → `model-erasure.sql` → `runs-format.sql` 순서로 적용한 뒤 `ai-integration.sql` → `ai-mutations.sql` → `worker-access.sql` → `worker-gateway.sql`을 적용한다. `readloop`, `readloop-worker` 두 Edge Function을 배포한다. 둘 다 gateway JWT 검사는 꺼져 있으나 함수 내부에서 각각 사용자 토큰/worker 토큰을 인증한다.

worker 전용 토큰은 암호학적 난수 32바이트를 64자리 hex로 만든다. 토큰 원문은 서버의 `backend/.env`에만 넣고 SHA-256 해시를 `ai_worker_credentials`에 등록한다. 이 PC의 토큰은 설정되어 있으며 기본 유효 기간은 90일이다. 토큰 폐기는 해당 행 `enabled=false`로 처리한다. 공유 ZIP에는 원문 토큰이 없다. 운영 서버용 토큰은 별도로 발급한다. `SUPABASE_SERVER_KEY` 방식도 지원하지만 앱 환경변수에는 절대 넣지 않는다.

OpenAI 재순위화를 나중에 사용할 때는 서버에만 `OPENAI_API_KEY`를 설정하고 `READLOOP_USE_OPENAI=1`로 변경한다. 모델은 제공 코드 기본값 `gpt-4o-mini`를 유지했다. 이 통합 검증에서는 OpenAI API를 호출하지 않았다.

Supabase 점검에서 기존 Auth의 유출 비밀번호 검사가 꺼져 있는 경고가 남아 있다. [Supabase 비밀번호 보안 안내](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)를 참고한다. 서버 전용 테이블의 'RLS enabled/no policy'는 앱 접근을 허용하지 않는 의도된 구성이다.
