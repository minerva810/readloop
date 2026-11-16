# Q&A 질문 생성

질문 생성 진입점은 [qa_question_generator.py](../../ai/qa/qa_question_generator.py)의
`generate_reading_questions()`입니다. 질문 문구와 유형을 관리하는
[question_bank.py](../../ai/qa/question_bank.py)는 질문 데이터만 포함합니다.
도서 카테고리를 질문용 장르로 바꾸는 순수 함수는
[genre_mapping.py](../../ai/qa/genre_mapping.py)에 있습니다.
추천 코드나 pandas·도서 카탈로그·임베딩 파일 없이 장르별 질문을 선택할 수 있습니다.

## 입출력 스키마와 분석 연결

기존 분석 스키마와 같은 Pydantic `StrictModel` 기반으로
[schemas.py](../../ai/qa/schemas.py)에서 Q&A 계약을 관리합니다. 미정의 필드는 거부합니다.

| 모델 | 역할 |
| --- | --- |
| `QuestionGenerationInput` | 도서·구조화 취향·이전 질문·답변 형식·백엔드 확인 값 |
| `QuestionGenerationOutput` | 질문 3개와 `answer_type`, `source`, `model` |
| `Question` | `{question_id, question, question_type, answer_type}` |
| `Answer` | `{question_id, answer}` |
| `QAAnswersInput` | 저장된 `questions` 3개와 `answers` 3개, 선택적 `question_set_id` |

`generate_reading_questions()`는 기존 키워드 인자 호출을 유지하면서 입력과 출력을 이 스키마로 검증합니다.
예를 들어 `QuestionGenerationInput(...).model_dump(mode="json")`을 함수의 키워드 인자로 전달할 수 있습니다.
도서 입력은 `title`, `author`, `category`, `description`, `user_genre`만 전달하고,
취향 입력은 `preferred_topics`, `preferred_elements`, `disliked_elements`, `preferred_categories` 문자열 배열을 사용합니다.
유효한 구조화 취향과 `has_cumulative_profile=True`가 모두 있어야 LLM을 사용합니다.
질문 생성 함수의 REST 라우트는 아직 제공하지 않습니다.

사용자는 독후감을 직접 작성하거나 Q&A에 답변해 같은 분석 기능을 사용합니다.
분석 입력은 공통 `AnalysisContent`에서 `input_type`으로 선택합니다.

| 선택 | 입력 필드 | LLM 분석 대상 |
| --- | --- | --- |
| `review` (기본값) | `review` 문자열 | 사용자가 직접 작성한 독후감 |
| `qna` | `qna: QAAnswersInput` | 사용자 답변. 질문·유형은 문맥으로만 참고 |

`review`와 `qna` 중 선택한 입력만 전달해야 합니다.
단일 분석과 7개 기록 프로필 생성에 모두 적용되며, 각 Q&A 세트는 기록 하나로 취급합니다.
분석 결과는 기존 taxonomy2 + no_evidence 스키마를 사용합니다.
백엔드 JSON 예시는 [Backend mapping](../Backend_mapping.md)을 참고하세요.
CLI도 동일한 `input_type`·`qna` 필드를 JSONL에 사용할 수 있습니다.
window 입력의 기존 `title`, `author`, `rating` 등 필수 메타데이터는 유지합니다.

## 질문 유형

| `question_type` | 분석 목적 | 예시 |
| --- | --- | --- |
| `emotion` | 감정 | 어떤 감정을 느꼈나요? |
| `aspect` | 선호 요소 | 가장 마음에 든 요소는 무엇인가요? |
| `evaluation` | 긍정·부정 평가 | 어떤 부분이 아쉬웠나요? |
| `reflection` | 생각·해석 | 책을 읽고 생각이 달라졌나요? |

모든 반환 질문에 유형이 포함됩니다. 규칙 질문은 목록에 명시된 유형을 사용하고,
LLM은 JSON Schema의 네 유형 중 하나를 반환해야 합니다.
`answer_type`은 답변 길이 형식(`short`, `descriptive`)이고 `question_type`과 별개입니다.
한 세트는 질문 3개이므로 네 유형을 모두 포함하도록 강제하지 않습니다.
각 선택 단계에서는 아직 사용하지 않은 유형을 우선하고, 모두 사용했다면 현재 세트에서 적게 선택된 유형을 고릅니다.
같은 조건에서는 기존 후보 순서 또는 과거 사용 순서를 유지합니다.
유형이 부족하더라도 유효한 질문 3개를 확보할 수 있으면 반환합니다.

## 소진 시 선택 순서

1. 현재 후보에서 이전 질문과 중복·유사하지 않은 질문을 우선 선택합니다.
2. 3개 미만이면 현재 장르·공통 후보와 문구가 일치하는 이전 질문만 재사용합니다. 유형 균형을 우선하며 같은 조건에서는 오래된 질문부터 선택합니다.
3. 그래도 부족하면 공통 질문, 남은 현재 후보 순으로 보충하며 이 단계에서는 과거와의 중복을 허용합니다.
4. 내부 중복 없는 유효한 3개를 확보하지 못했을 때 `QuestionGenerationError`를 반환합니다.

현재 세트 내부는 모든 단계에서 중복을 금지합니다. 정규화 문자열이 같거나
`SequenceMatcher` 유사도가 0.80 이상이면 유사 질문으로 판단합니다.
규칙 경로의 현재 후보에는 장르 질문과 공통 질문을 모두 포함해 사용하지 않은 질문을 최대한 활용합니다.
LLM 경로에도 같은 과거 재사용·공통 보충 정책을 적용합니다.
LLM의 질문 유형이 한쪽으로 편중되면 사용하지 않은 공통 질문으로 목적을 다양화할 수 있습니다.
다른 장르의 과거 질문은 표현이 비슷하다는 이유만으로 재사용하지 않습니다.
재사용 자격은 정규화 문구 일치로 확인하고, 현재 세트 중복 방지는 유사도 검사로 별도 처리합니다.
질문은 공백 정리 후 8~160자이고 물음표로 끝나야 합니다.

## 백엔드의 누적 프로필 확인

`has_cumulative_profile` 기본값은 `False`입니다. 백엔드가 유효한 누적 프로필을 확인해
명시적으로 `True`를 전달하고, 취향 문자열 배열에도 유효한 값이 있을 때만 LLM을 호출합니다.
프로필 객체만 전달하거나 `False`를 전달하면 규칙 질문을 사용합니다.
`None`, 숫자, 문자열 등 bool 이외의 값은 거부합니다.

```python
result = generate_reading_questions(
    book={"title": "읽은 책", "user_genre": "소설"},
    preference_profile={"preferred_topics": ["인물의 성장"]},
    has_cumulative_profile=True,  # 백엔드에서 유효한 누적 프로필을 확인한 경우
)
```

## 이전 질문 전달

`previous_questions`는 **오래된 것부터 최신 순서**로 전달합니다.
동일·유사 질문이 반복된 경우 마지막 사용을 기준으로 재사용 순서를 정합니다.
전체 전달 이력으로 중복을 판단하며, LLM 프롬프트에는 최근 최대 15개만 전달합니다.

```python
from ai.qa.qa_question_generator import generate_reading_questions

result = generate_reading_questions(
    book={"title": "읽은 책", "user_genre": "소설"},
    previous_questions=[
        {"question": "어떤 감정을 느꼈나요?", "question_type": "emotion"},
        {"question": "책을 읽고 생각이 달라졌나요?", "question_type": "reflection"},
    ],
    answer_type="descriptive",
)
```

기존 문자열 배열도 받을 수 있습니다. 기존 질문이 목록 문구와 일치하면 목록 유형을 사용하고,
그 외 문자열은 키워드로 유형을 추정합니다. 정확한 라벨을 유지하려면 반환된 질문 객체를 저장해 다시 전달하세요.
잘못된 입력이나 명시적인 `fallback_on_llm_error=False` 사용 시 LLM 실패는 별도 오류로 처리됩니다.

반환 질문 예시:

```json
{
  "question_id": "Q1",
  "question": "어떤 감정을 느꼈나요?",
  "question_type": "emotion",
  "answer_type": "descriptive"
}
```

`questions` 배열 외에 기존 `source`, `model`, 최상위 `answer_type`도 유지합니다.
`Q1`~`Q3`은 세트 안의 ID이며 전체 시스템에서 고유한 ID는 아닙니다.
답변을 제출할 때는 저장된 질문 ID와 맞춥니다. 중복·누락·불일치 ID나 빈 답변은 거부합니다.
분석 API에는 `qna` 객체를 그대로 전달하며 서버가 ID로 답변을 정렬합니다.
`qa_answers_to_review_text()`는 기존 텍스트 연동을 위한 보조 함수로 남겨 두며,
이제 질문 문구를 제외한 **사용자 답변만** 저장된 질문 순서로 연결합니다.
질문을 사용자 발언에 합쳐서 분석하는 이전 변환 방식은 사용하지 않습니다.

## 질문 목록 편집

`question_bank.py`의 장르·답변형 배열에 다음 객체를 추가하거나 수정합니다.

```python
{"question": "책을 읽고 생각이 달라졌나요?", "question_type": "reflection"}
```

`{title}` 자리표시자를 사용할 수 있습니다. 선택·중복 검사·LLM·fallback 코드는 목록 파일에 넣지 않습니다.
공통 질문은 `RULE_QUESTIONS["기타"]`에서 관리합니다.

## 검증

저장소 루트에서 실행합니다. 테스트는 실제 API를 호출하지 않습니다.

```powershell
.venv/Scripts/python.exe -m unittest discover -s ai/qa/tests -v
```

현재 분석 프로필 형식과 Q&A의 입력 형식 차이, 모델 호출 공통화 등 남은 이식 과제는
[추천·Q&A 이식 검토](../recommend/INTEGRATION_REVIEW.md)를 참고하세요.
