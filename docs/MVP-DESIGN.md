# ReadLoop MVP 설계도 및 구조도

작성일: 2026-10-14

첨부 요구사항의 16.1 MVP 필수 기능을 기준으로 한 목표 설계다. 현재 구현을 그대로 묘사하는 문서가 아니며, 아래 구현 대조표에서 기존 기능과 추가할 기능을 구분한다. 이 문서 작성으로 앱이나 실제 DB를 변경하지 않았다.

## 범위와 설계 기준

- 포함: 가입·로그인, 동의, 도서 검색·서재, 독서 기록 관리·진척도, AI 요약·간단한 피드백, 장르 중심 취향 축적, 후보군 기반 LLM 추천·추천 이유, 기본 행동 기록, 데이터 보호·삭제·오류 안내.
- 제외: 임베딩·벡터 검색, 도서 feature 자동 추출, 세부 감정·aspect·reader response 기반 추천, 추천 다양성 최적화, 독서 목표·게이미피케이션, 사용자 간 기능, 관리자 전용 화면, AI 결과 수정 기능.
- 문서의 '7개 이상'은 분석 가능한 기록이 7개 이상 누적되면 정확히 7개씩 처리하는 것으로 해석한다. 기존 GitHub 입력 규격을 유지한다.
- 나이대·성별·선호 장르는 사용자가 입력한다. 독후감으로 나이·성별을 추정하지 않는다. 미입력 시 장르·독서 이력만으로 추천한다.
- 자주 읽는 장르는 서재와 도서 분류로 집계한다. 동일 책에 기록을 여러 번 작성했다고 읽은 책 수가 중복 증가하지 않게 한다.
- FR-03은 계정 관리를 MVP 이후로 두지만 FR-22는 삭제·탈퇴를 필수로 둔다. 이 설계는 최소 삭제·탈퇴 기능을 포함하고 확장 계정 관리 화면은 제외한다.
- FR-05에 따라 일반 기록 편집·삭제는 분석 시작 전까지만 허용하는 목표 설계다. 별도의 개인정보 삭제·탈퇴 요청은 분석 완료 여부와 관계없이 관련 원문·분석·입력 사본을 함께 삭제한다.

## 1. 화면 및 사용자 흐름

```mermaid
flowchart TD
    Entry[앱 시작] --> Auth{로그인 상태}
    Auth -->|미로그인| Join[회원가입 · 약관 및 개인정보 동의]
    Join --> Verify[이메일 인증 · 로그인]
    Auth -->|로그인됨| Home[홈]
    Verify --> Home
    Home --> Library[내 서재 · 독서 진행도]
    Home --> Search[도서 검색 · 상세 정보]
    Search --> Add[내 서재에 추가]
    Add --> Library
    Library --> Write[날짜 · 독후감 · 별점 · 페이지 입력]
    Write --> Save[기록 저장]
    Save --> History[도서별 · 날짜별 기록 조회]
    History --> Edit[분석 시작 전 기록 수정 · 삭제]
    Edit --> History
    Save --> Count{분석 가능한 기록 7개 이상}
    Count -->|아니오| History
    Count -->|예| Consent[AI 이용 동의 · 분석 요청]
    Consent --> Analysis[요약 · 피드백 · 처리 상태 확인]
    Analysis --> Taste[선호 장르 · 자주 읽는 장르 확인]
    Taste --> Recommend[추천 도서 · 추천 이유]
    Recommend --> Search
    Home --> Profile[기본 정보 · 동의 관리]
    Profile --> Erase[데이터 삭제 · 회원 탈퇴]
```

홈·서재·검색·프로필은 기존 앱의 메뉴를 유지한다. 분석과 추천은 홈에서 접근한다. 오류나 기록 부족 상태에서도 기존 기록 조회는 가능하다. 목표 달성 알림은 독서 목표 기능이 범위 밖이므로 제외한다.

## 2. 전체 시스템 구조

아래는 실제 AI까지 연결했을 때의 MVP 목표 구조다. `AI 작업 처리 서버`와 실제 AI 연결은 현재 추가 구현이 필요하다.

```mermaid
flowchart LR
    User[사용자] --> App[Expo 앱\nAndroid · iOS · Web]
    App <-->|이메일 인증 · 세션| Auth[Supabase Auth]
    App <-->|인증 토큰 · 요청 · 결과 조회| API[Supabase Edge Function\n권한 확인 · 입력 검증 · 요청 제한]
    API <-->|소유자 확인 · 트랜잭션| DB[(Supabase PostgreSQL\n사용자별 접근 제한)]
    API <-->|도서 검색 · 허용된 메타데이터| Books[외부 도서 API\n카카오 · 정보나루 등]
    API -->|분석 작업 등록| DB
    DB <-->|작업 수령 · 검증된 결과 저장| Worker[AI 작업 처리 서버\nPython 분석 코드 · 추천 처리]
    Worker <-->|독후감 본문| Analyze[분석·요약 LLM]
    Worker <-->|후보 도서 · 최소 취향 정보| RecLLM[추천 LLM]
    Worker --> Logs[개인정보 최소화 오류 로그]
    API --> Logs
```

설계상 AI 처리 시간 동안 앱이 긴 연결을 유지하지 않도록 작업을 등록하고 상태를 재조회한다. 현재 코드는 Edge Function에서 모의 결과를 즉시 만들고 반환하는 동기 방식이다. 작업 처리 서버 전환 시 원자적 작업 선점, 실행별 식별자, 중복 결과 반영 방지, 제한된 재시도와 처리 중 heartbeat를 추가하고 현재 고정 2분 중단 판정도 실제 추론 시간에 맞춰 변경한다.

앱에 서버 권한 키나 LLM API 키를 넣지 않는다. 가입·로그인은 Auth가 담당하고, DB에는 사용자별 접근 정책을 적용한다. 서버 쓰기는 인증된 사용자와 데이터 소유자를 다시 확인한다. 외부 데이터의 장르·페이지 정보가 부족하면 허용된 다른 출처 또는 사용자 보완 입력을 사용하며 API가 모든 필드를 제공한다고 가정하지 않는다.

## 3. 기록 저장부터 AI 결과 수신까지

```mermaid
sequenceDiagram
    actor U as 사용자
    participant E as Expo 앱
    participant S as 서버 API
    participant D as Supabase DB
    participant W as AI 작업 처리 서버
    participant L as LLM
    U->>E: 책 등록 · 독후감 작성
    E->>S: 인증 토큰 + 기록 저장 요청
    S->>S: 소유자 · 날짜 · 페이지 검증
    S->>D: 원문 저장 + 독서 진행도 갱신
    D-->>S: 저장 완료
    S-->>E: 저장 완료 표시
    U->>E: 기록 7개 이상 누적 후 분석 요청
    E->>S: AI 동의 확인 + 분석 요청
    S->>D: 본인 기록 7개 선점 + 입력 JSON 저장
    D-->>S: window_id · queued 상태
    S-->>E: 요청 접수 · 처리 상태 표시
    W->>D: 대기 작업 선점 · processing
    loop 독후감 7개
        W->>L: 본문 분석 · 요약 요청
        L-->>W: 결과 또는 오류
    end
    W->>W: runs 형식 · ID · 결과 검증
    W->>D: 전체 결과 + 개별 성공·실패 결과 저장
    W->>D: 읽은 도서의 장르 집계 갱신
    E->>S: window_id로 처리 상태 조회
    S->>D: 본인 실행 결과 조회
    D-->>S: 저장된 결과
    S-->>E: 요약 · 피드백 · 오류 상태
    E-->>U: 결과 표시
```

기존 runs 규격의 개별 결과에는 독후감 요약 필드가 없다. `preference_profile.summary`는 7개 묶음의 취향 요약이므로 개별 독후감 요약으로 표시하면 안 된다. FR-07을 충족하려면 별도 요약 작업/어댑터를 추가하고 요약·피드백을 `reflections.summary_result`에 저장한다. 기존 runs 객체에 임의 필드를 추가하지 않는다. 위 시퀀스의 요약 요청·저장은 이 추가 설계를 포함한다. 요약과 기존 분석 상태는 별도로 관리해 한쪽 실패가 다른 쪽 성공을 지우지 않게 한다.

개별 분석 일부 실패 시 성공 결과를 유지한다. 취향 집계 생략·실패 시 runs 내부의 `output`은 없는 상태 그대로 저장한다. 앱에는 실행 묶음 전체 상태와 기록별 상태를 구분해서 표시한다. 기존 GitHub의 선택적 고급 취향 집계는 MVP의 장르 통계와 구별하며 MVP 추천의 필수 의존으로 두지 않는다.

## 4. 데이터 구조도 — MVP 목표 ERD

아래는 주요 업무 데이터만 표시한 목표 ERD다. `CONSENTS`, `READING_EVENTS`, `PREFERENCE_STATS`는 제안 테이블이다. 기존 테이블에도 일부 열 추가가 필요하며, 현재 운영 DB의 구조를 그대로 표시한 ERD는 아니다. 외부 도서 정보는 기존 `catalog`와 `library.book` JSONB를 유지하며, 직접 등록한 책도 허용하므로 catalog FK를 강제하지 않는다.

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : profile
    AUTH_USERS ||--o{ CONSENTS : agrees
    AUTH_USERS ||--o{ LIBRARY : owns
    AUTH_USERS ||--o{ REFLECTIONS : writes
    LIBRARY ||--o{ REFLECTIONS : contains
    AUTH_USERS ||--o{ MODEL_RUNS : requests
    AUTH_USERS ||--o| PREFERENCE_STATS : accumulates
    AUTH_USERS ||--o| RECOMMENDATIONS : receives
    AUTH_USERS ||--o{ READING_EVENTS : acts

    AUTH_USERS {
        uuid id PK
        string email
    }
    PROFILES {
        uuid user_id PK,FK
        string age_range
        string gender
        string_array favorite_genres
        boolean ai_consent
        bigint revision
    }
    CONSENTS {
        uuid id PK
        uuid user_id FK
        string purpose
        string document_version
        boolean agreed
        timestamp recorded_at
    }
    CATALOG {
        string isbn PK
        jsonb book
        jsonb source_policy
        timestamp fetched_at
    }
    LIBRARY {
        uuid id PK
        uuid user_id FK
        jsonb book
        string status
        int current_page
        int total_pages
    }
    REFLECTIONS {
        uuid id PK
        uuid user_id FK
        uuid user_book_id FK
        date day
        text body
        int rating
        int start_page
        int end_page
        string status
        jsonb analysis
        jsonb summary_result
        string summary_status
        timestamp created_at
        timestamp updated_at
    }
    MODEL_RUNS {
        uuid id PK
        uuid user_id FK
        string mode
        string status
        jsonb input
        jsonb output
        text error
        timestamp created_at
        timestamp finished_at
    }
    PREFERENCE_STATS {
        uuid user_id PK,FK
        jsonb genre_counts
        int read_book_count
        bigint source_revision
        timestamp updated_at
    }
    RECOMMENDATIONS {
        uuid user_id PK,FK
        jsonb items
        bigint source_revision
        timestamp created_at
    }
    READING_EVENTS {
        uuid id PK
        uuid user_id FK
        uuid user_book_id
        string event_type
        timestamp created_at
    }
```

주요 데이터 연결:

- `model_runs.id`는 입력의 `window_id`다. `input.reviews[].review_id`는 `reflections.id`와 논리적으로 연결된다. JSONB 내부에는 SQL 외래키 제약을 걸지 않으므로 서버가 소유자·ID·7개 기록의 중복 여부를 검증한다.
- `model_runs.output`에는 runs 객체 전체를 저장하고, 개별 성공 결과는 `reflections.analysis.model_result`에 연결한다. 7개 원문 사본은 `model_runs.input`에 있으므로 삭제 시 함께 처리한다.
- `summary_result`는 요약·피드백과 오류 정보를 저장하는 추가 필드다. `summary_status`는 대기·처리·완료·실패를 구분한다.
- `source_revision`은 기록·기본 정보 변경 이후 이전 추천을 최신 결과로 표시하지 않도록 하는 추가 버전 값이다.
- `READING_EVENTS`는 관심/서재 추가·독서 시작/완료·추천 선택·기록 작성 이벤트를 최소한으로 기록한다. MVP에서 행동 임베딩이나 정교한 행동 모델은 만들지 않는다.
- `source_policy`는 출처·이용조건 참조·캐시 만료 같은 관리 정보를 담는 제안 필드다. 콘텐츠 저장 권한을 자동으로 부여하는 필드가 아니다.
- 인증 정보는 Supabase Auth가 관리하며 공개 프로필 테이블에 비밀번호를 저장하지 않는다.

## 5. MVP 추천 처리 흐름

```mermaid
flowchart TD
    Profile[사용자 입력\n선호 장르 · 나이대 · 성별] --> Filter[서버에서 추천 후보 선정]
    Stats[자주 읽는 장르\n도서별 중복 제거 집계] --> Filter
    History[이미 읽은 도서 목록] --> Filter
    Catalog[이용 가능한 도서 목록\n장르 · 서지정보 · 출처] --> Filter
    Filter --> Check{후보가 충분한가}
    Check -->|아니오| Broaden[선호 장르 조건 완화\n확인 가능한 도서로 후보 보충]
    Broaden --> Candidates[선정된 후보 도서 목록]
    Check -->|예| Candidates
    Candidates --> LLM[LLM에 후보와 최소 취향 정보 전달]
    LLM --> Validate{후보 내 도서 ID인가\n추천 이유와 형식이 유효한가}
    Validate -->|예| Save[추천 목록 · 이유 · 기준 버전 저장]
    Save --> View[Expo에서 추천 결과 확인]
    Validate -->|아니오 또는 호출 실패| Error[오류 안내 · 재시도\n이전 결과는 기준 시점 표시]
```

나이대·성별에 근거한 필터는 실제로 근거 있는 데이터나 규칙이 있을 때만 적용한다. 근거가 없으면 이를 이유로 책을 배제하지 않는다. LLM에는 이메일·비밀번호·실사용자 식별자를 보내지 않고 추천에 필요한 정보만 전달한다. LLM이 후보 밖의 도서를 만들어 추천하지 않도록 서버가 도서 ID를 대조한다. 이 흐름에는 임베딩 검색이 없다.

## 6. 개인정보 삭제 및 오류 처리

- 분석 시작 전 일반 편집/삭제는 독서 진행도와 장르 집계를 다시 계산하고 기존 추천의 기준 버전을 무효화한다. 이미 분석 완료된 기록을 수정 때문에 자동 재분석하지 않는다.
- 개인정보 삭제/탈퇴 시 대상 원문, 요약·분석, 원문이 포함된 실행 입력·출력 사본, 취향 통계, 추천, 행동 기록을 삭제하거나 남은 기록으로 재계산한다. 모델 호출 로그에도 원문이 들어갈 수 있으므로 같은 삭제 범위로 취급한다.
- 탈퇴 시 세션을 종료하고 계정과 연결 데이터를 삭제한다. 백업 및 외부 AI 제공자의 보관·삭제 범위는 별도로 정하고 사용자에게 안내한다. 앱 DB 삭제가 외부 보관본의 즉시 삭제까지 보장한다고 표현하지 않는다.
- 일반 운영 로그에는 이메일·독후감 원문을 남기지 않고 오류 코드와 필요한 요청 식별자를 사용한다.
- DB 저장 실패, 도서 API 실패, 개별 분석 실패, 요약 실패, 추천 실패를 분리해 안내한다. 일부 실패가 원문이나 성공한 다른 결과를 지우지 않게 한다.

## 7. 현재 구현과 MVP 목표 차이

현재 구현은 이 작업에서 읽은 로컬 소스 기준이다. 이번 문서 작성에서는 운영 DB를 재조회하거나 GitHub 최신 커밋을 재확인하지 않았다.

| 영역 | 현재 코드 | MVP 완성을 위해 추가할 내용 |
|---|---|---|
| 가입·로그인 | Supabase Auth 연동 | 약관·개인정보 동의 버전 및 시각 저장 |
| 도서·독후감 | 서재, 기록, 진행도, 사용자 구분 | 기록 생성·수정 시각, 출처 관리 보강 |
| 수정·삭제 | 분석 시작 후 수정 제한, 삭제 처리 존재 | 일반 삭제를 분석 전으로 제한하고 개인정보 삭제와 분리 |
| 분석 입출력 | 7개 입력과 runs v2 검증·모의 출력 저장 | 실제 Python/LLM 연결, 작업 처리·재시도 상태 관리 |
| 개별 요약 | GitHub 개별 분석 규격에 요약 필드 없음 | 별도 요약·피드백 생성 및 저장 |
| 장르 취향 | 기본 정보와 분석 실행 이력 저장 | 고유 도서 기준 장르 통계 누적·갱신 |
| 추천 | 저장 테이블 존재, 실제 추천 호출 미연결 | 후보 선정, LLM 선택, 후보 ID 검증, 추천 근거 저장 |
| 행동 | 서재 상태·독서 기록으로 일부 파악 가능 | 최소 이벤트 이력 저장 |
| 실제 AI 표시 | mode=mock 제약, 모의 분석 안내 | 실제 실행 모드·표시 추가, 요약 작업 상태 분리 |
| 개인정보·접근 | RLS, 서버 쓰기, 데이터 삭제·탈퇴 | 새 데이터의 접근 정책과 보존·삭제 절차 확대 |

참고 소스: `supabase/schema.sql`, `supabase/model-bridge.sql`, `supabase/model-erasure.sql`, `supabase/runs-format.sql`, `src/model-contract.ts`, `supabase/functions/readloop/index.ts`.
