# 모델 공통 실행 조건

이 폴더의 JSON 설정 8개와 LLMConfig의 공통 기본값을 다음 조건으로 맞췄습니다.

| 항목 | 공통 설정 |
|---|---|
| timeout_seconds | 호출당 150초 |
| max_tokens | 8192토큰 |
| max_retries | 1 (최초 호출 포함 최대 2회) |
| response_format | json_schema (필수) |
| temperature | null, 요청에서 생략 |
| version | 2 |
| prompt_language | ko |
| input_policy | review_rating |
| batch_analysis | true |
| aggregate_profile | false |

모든 모델에 JSON Schema 강제 출력 옵션을 보냅니다. Ollama는 `format`에 스키마를 전달하고 API·RunYourAI는 `response_format.type=json_schema`, `strict=true`를 사용합니다. 응답의 로컬 스키마 검증도 유지합니다. 설정의 `prompt` 모드는 허용하지 않으며 서버가 스키마 출력을 지원하지 않으면 오류로 처리합니다. 프롬프트 출력으로 자동 전환하지 않습니다.

단건·윈도우 모두 검증 오류, timeout, 연결 오류에 최대 1회 재시도합니다. 윈도우 재시도는 7개 리뷰 전체를 다시 생성합니다. 재시도에도 실패하면 최종 오류를 반환하며, 각 호출의 attempt를 로그에 남깁니다. timeout 150초는 호출별 제한이므로 전체 요청은 약 300초와 처리 오버헤드가 걸릴 수 있습니다. HTTP 오류는 자동 재시도하지 않습니다.

Temperature는 모든 요청에서 생략하지만 각 제공자의 기본 샘플링 값까지 같아지는 것은 아닙니다. 온도 파라미터 지원이 확인된 모델만으로 실험할 때는 같은 수치를 명시하는 별도 설정을 사용하세요.

Ollama 컨텍스트는 모두 16384토큰으로 맞췄습니다. API 모델에는 Ollama 전용 context_length를 보내지 않으며 각 제공자의 모델 한도를 사용합니다. 토큰화 방식과 reasoning token 포함 여부가 다를 수 있으므로 같은 8192 한도가 같은 본문 길이를 보장하지 않습니다.

모델명·endpoint·인증 환경 변수는 제공자별로 유지합니다. OpenAI 직접 호출은 max_completion_tokens, RunYourAI·일반 호환 API는 max_tokens, Ollama는 num_predict로 동일한 출력 예산을 전달합니다.

기존 reports의 metadata는 과거 실행 조건 기록이므로 수정하지 않았습니다. 통일 조건의 비교 결과는 새로 추론·평가해 생성해야 합니다. 설정 변경으로 fingerprint가 달라진 윈도우는 --resume에서도 다시 생성됩니다. API 서버는 재시작해야 새 설정이 반영됩니다. READLOOP_LLM_TIMEOUT_SECONDS 환경 변수가 설정되어 있으면 API 서버의 timeout은 해당 값이 우선합니다.
