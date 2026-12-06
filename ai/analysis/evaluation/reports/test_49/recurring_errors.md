# ReadLoop 모델 공통 반복 오답과 Gold 정답

같은 리뷰 49건을 평가한 Prompt v1, v5, v6에서 **동일한 4개 이상 모델이 세 버전 모두 반복한 오류는 42개, 해당 리뷰는 24건**입니다. 이 중 **19개 오류**는 다섯 모델 모두에서 반복됐습니다. v5와 v6에서 동일한 4개 이상 모델이 공통으로 틀린 항목 중 세 버전 기준에 들지 않는 오류는 **32개**입니다.

| 평가 항목 | 세 버전 공통 오류 | v5와 v6에서 추가 확인 |
| --- | ---: | ---: |
| Sentiment | 1 | 0 |
| Emotion | 7 | 15 |
| Aspect | 26 | 16 |
| Reader Response | 8 | 1 |
| 합계 | **42** | **32** |

## 대표 문제와 정답

- **한라산의 눈물** · `U0003 / W0001 / R0003`. 세 버전에서 다섯 모델 모두 `positive`로 분류했습니다. Gold는 **`mixed`**입니다. 리뷰에 잔인하고 충격적이어서 읽기 힘든 부분과, 다음 내용이 궁금해지고 읽기 쉬웠다는 평가가 함께 있습니다.
- **이기적 유전자** · `U0002 / W0001 / R0005`. Gold Emotion은 **`Surprise`**입니다. 강하게 싸우는 편이 유리하다는 기존 예상이 상대의 행동과 전투 비용에 따라 달라질 수 있다는 설명으로 바뀝니다. v1에서 4개, v5와 v6에서 5개 모델이 누락했습니다.
- **파리 대왕** · `U0001 / W0003 / R0020`. 다섯 모델이 세 버전 모두 사건과 주제를 적게 추출했습니다. Gold는 **`EVENT_EXAMPLE` 4건, `TOPIC_IDEA` 4건**을 포함합니다. 예를 들어 돼지의 죽음과 랠프 포위는 Gold에서 서로 다른 사건입니다. 나머지 Aspect를 포함한 Gold 11건은 아래 표에 있습니다.
- **어린 왕자** · `U0001 / W0003 / R0017`. 다섯 모델이 세 버전 모두 `AGREEMENT`를 누락했습니다. Gold Reader Response는 **`COGNITIVE_RESPONSE`, `AGREEMENT`**입니다. 독자가 여우의 설명을 읽고 관계에서 존재의 특별함이 생긴다는 해석을 기록한 사례입니다.
- **사피엔스** · `U0005 / W0001 / R0007`. 다섯 모델이 세 버전 모두 `TOPIC_IDEA`를 누락하고 `ARGUMENT_INFORMATION`을 과다 추출했습니다. Gold에서 **공유된 이야기와 제도가 협력을 가능하게 한다는 관점**은 `TOPIC_IDEA`이고, **역사 현상을 하나의 틀로 묶는 주장**은 `ARGUMENT_INFORMATION`입니다. 두 항목의 경계는 Gold 기준으로 기록했습니다.

## 집계 기준

- 오류 1개는 같은 `user_id / window_id / review_id`의 평가 항목, 라벨, 오류 방향을 기준으로 셉니다. 괄호의 **4/5/5**는 v1/v5/v6에서 그 오류를 낸 모델 수입니다. **공통 4개**는 해당 비교 기간 내내 같은 오류를 낸 모델 수입니다.
- Emotion과 Reader Response는 라벨의 누락·과다를 셉니다. Aspect는 리뷰 안에서 **카테고리별 Gold 항목 수**와 예측 항목 수를 비교합니다. Aspect의 `Gold 4건 · v6 1~3건`은 해당 카테고리만의 정답 수와 v6 모델 5개의 예측 범위입니다. 개별 대상의 문자열 일치나 대상별 감성 일치 여부는 별도 진단 항목입니다.
- Gold 열에는 해당 평가 항목의 전체 정답을 원문대로 실었습니다. `[]`는 정답 배열이 비어 있다는 뜻입니다. v5 Luna는 자체 저장 예측으로 집계했습니다. [리뷰 원문](../../../data/test/input.jsonl) · [Gold](../../../data/test/gold.jsonl) · [v1 예측](../../../runs/test_49/prompt_v1) · [v5 예측](../../../runs/test_49/prompt_v5) · [v6 예측](../../../runs/test_49/prompt_v6) · [v5 비교 문서](prompt_v5/comparison.md)

## 세 버전 공통 반복 오답

### Sentiment

| 리뷰 | 반복 오답 | Gold 정답 전체 |
| --- | --- | --- |
| `U0003 / W0001 / R0003` 한라산의 눈물 | 세 버전 모두 `positive` 5건 (5/5/5, 공통 5개) | `mixed` |

### Emotion

| 리뷰 | 반복 오답 | Gold 정답 전체 |
| --- | --- | --- |
| `U0001 / W0003 / R0020` 파리 대왕 | 누락 `Empathy` (4/5/5, 공통 4개) | `Empathy`, `Surprise`, `Fear_Anxiety` |
| `U0002 / W0001 / R0005` 이기적 유전자 | 누락 `Surprise` (4/5/5, 공통 4개) | `Surprise` |
| `U0003 / W0001 / R0001` 나는 나를 사랑해서 나를 혐오하고 | 누락 `Disappointment_Boredom` (4/5/5, 공통 4개) | `Sadness`, `Disappointment_Boredom` |
| `U0003 / W0001 / R0003` 한라산의 눈물 | 과다 `Interest` (5/5/4, 공통 4개) | `Surprise`, `Fear_Anxiety` |
| `U0004 / W0001 / R0001` 급류 | 과다 `Interest` (4/4/5, 공통 4개) | `Joy`, `Fear_Anxiety`, `Empathy` |
| `U0004 / W0001 / R0002` 급류 | 과다 `Interest` (5/5/4, 공통 4개) | `Empathy`, `Sadness` |
| `U0004 / W0001 / R0004` 급류 | 과다 `Interest` (5/4/4, 공통 4개) | `Sadness`, `Empathy` |

### Aspect

| 리뷰 | 반복 오답 | Gold Aspect 전체 (`category` · 대상 · `sentiment`) |
| --- | --- | --- |
| `U0001 / W0001 / R0002` 인간 실격 | 과다 `AUTHOR_STYLE` (4/5/4, 공통 4개, Gold 0건 · v6 0~1건) | `PERSON_CHARACTER` 요시코의 솔직함과 순수함 (`positive`) |
| `U0001 / W0002 / R0008` 내 언어의 한계는 내 세계의 한계이다 | 과다 `ARGUMENT_INFORMATION` (4/5/5, 공통 4개, Gold 0건 · v6 1~2건) | `AUTHOR_STYLE` 설명 방식 (`positive`) · `TOPIC_IDEA` 언어와 생각의 관계 (`neutral`) |
| `U0001 / W0003 / R0017` 어린 왕자 | 누락 `ARGUMENT_INFORMATION` (4/4/4, 공통 4개, Gold 1건 · v6 0~1건) · 누락 `PERSON_CHARACTER` (5/5/5, 공통 5개, Gold 3건 · v6 1건) · 누락 `TOPIC_IDEA` (5/5/5, 공통 5개, Gold 2건 · v6 0~1건) | `TOPIC_IDEA` 등장인물들이 상징하는 인간의 욕망 (`neutral`) · `PERSON_CHARACTER` 권위를 상징하는 왕 (`neutral`) · `PERSON_CHARACTER` 인정욕을 상징하는 허영심 많은 사람 (`neutral`) · `PERSON_CHARACTER` 소유욕과 탐욕을 상징하는 사업가 (`neutral`) · `ARGUMENT_INFORMATION` 여우가 설명하는 길들인다는 것의 의미 (`neutral`) · `TOPIC_IDEA` 관계와 함께한 시간을 통해 형성되는 존재의 가치 (`neutral`) |
| `U0001 / W0003 / R0018` 수레바퀴 아래서 | 누락 `PERSON_CHARACTER` (5/5/5, 공통 5개, Gold 2건 · v6 1건) · 누락 `TOPIC_IDEA` (5/5/5, 공통 5개, Gold 3건 · v6 1~2건) | `PERSON_CHARACTER` 주변의 기대와 교육기관의 규칙에 순응하는 한스 (`neutral`) · `PERSON_CHARACTER` 자신의 생각과 감정을 표현하며 기존 질서에 저항하는 하일너 (`neutral`) · `TOPIC_IDEA` 사회적 순응과 저항의 관계 (`neutral`) · `TOPIC_IDEA` 개인의 자유와 행동의 선택 동기 (`neutral`) · `TOPIC_IDEA` 사회적 평가와 주변의 기대가 개인의 선택에 미치는 영향 (`neutral`) |
| `U0001 / W0003 / R0019` 파리 대왕 | 누락 `EVENT_EXAMPLE` (5/5/5, 공통 5개, Gold 3건 · v6 0~1건) | `SETTING_CONTEXT` 문명사회와 격리된 외딴 섬 (`neutral`) · `EVENT_EXAMPLE` 소년들이 리더와 규칙을 정하며 섬 생활에 적응하는 과정 (`neutral`) · `TOPIC_IDEA` 소라가 상징하는 권력 (`neutral`) · `PERSON_CHARACTER` 리더의 자리를 탐내는 잭 (`neutral`) · `EVENT_EXAMPLE` 잭이 랠프의 무리에서 독립하여 새로운 집단을 형성하는 사건 (`neutral`) · `EVENT_EXAMPLE` 잭의 무리가 불을 훔치고 사냥하며 생활하는 과정 (`neutral`) · `PERSON_CHARACTER` 원초적이고 야만적인 특성을 드러내는 잭의 무리 (`neutral`) |
| `U0001 / W0003 / R0020` 파리 대왕 | 누락 `EVENT_EXAMPLE` (5/5/5, 공통 5개, Gold 4건 · v6 0~3건) · 누락 `TOPIC_IDEA` (5/5/5, 공통 5개, Gold 4건 · v6 1~2건) | `EVENT_EXAMPLE` 소년들이 멧돼지 사냥을 흉내 내며 폭력성을 드러내는 사건 (`neutral`) · `EVENT_EXAMPLE` 사냥 잔치에서 사이먼이 죽음을 맞이하는 사건 (`neutral`) · `AUTHOR_STYLE` 사이먼을 짐승으로 자연스럽게 바꾸어 서술하는 방식 (`positive`) · `TOPIC_IDEA` 권력욕과 목표에 대한 집착 (`neutral`) · `TOPIC_IDEA` 군중심리와 집단 속에서 표출되는 인간의 폭력성 (`neutral`) · `SETTING_CONTEXT` 문명사회와 격리된 섬에 미성숙한 소년들이 모인 환경 (`neutral`) · `EVENT_EXAMPLE` 안경과 불을 되찾으려던 돼지의 죽음 (`neutral`) · `EVENT_EXAMPLE` 잭의 무리가 랠프를 사냥하듯 포위하는 사건 (`neutral`) · `PERSON_CHARACTER` 힘의 논리에 따르며 대화가 통하지 않는 잭의 무리 (`negative`) · `TOPIC_IDEA` 사회질서와 문명에 의해 억제되는 인간의 야만성 (`neutral`) · `TOPIC_IDEA` 인간성의 본질과 인간적이라는 표현의 의미 (`neutral`) |
| `U0001 / W0003 / R0021` 파리 대왕 | 누락 `AUTHOR_STYLE` (5/5/5, 공통 5개, Gold 3건 · v6 1건) · 누락 `TOPIC_IDEA` (5/5/5, 공통 5개, Gold 3건 · v6 1건) | `AUTHOR_STYLE` 인물을 세심하게 서술하는 방식 (`positive`) · `AUTHOR_STYLE` 랠프와 잭을 리더와 추장 또는 대장으로 구분하여 서술하는 방식 (`positive`) · `AUTHOR_STYLE` 소년들의 심리와 시야를 반영하여 사이먼을 짐승으로 바꾸어 서술하는 방식 (`positive`) · `TOPIC_IDEA` 소년과 어른에게 공통적으로 나타나는 권력욕과 야망 (`neutral`) · `TOPIC_IDEA` 미성숙한 인간에게서 정제되지 않은 형태로 표출되는 욕망 (`neutral`) · `TOPIC_IDEA` 인간의 욕망과 본성에 대한 탐구 (`positive`) |
| `U0002 / W0001 / R0002` 인간 실격 | 과다 `TOPIC_IDEA` (4/4/4, 공통 4개, Gold 0건 · v6 0~1건) | `PERSON_CHARACTER` 요조의 방탕한 생활 (`neutral`) |
| `U0003 / W0001 / R0001` 나는 나를 사랑해서 나를 혐오하고 | 과다 `TOPIC_IDEA` (4/4/4, 공통 4개, Gold 0건 · v6 0~1건) | `AUTHOR_STYLE` 나를 닮은 것들은 나를 닮아 슬프다라는 문장 (`neutral`) · `AUTHOR_STYLE` 노인의 죽음을 직설적으로 표현한 문장 (`negative`) |
| `U0003 / W0001 / R0004` 우리의 여름에게 | 과다 `PERSON_CHARACTER` (5/5/5, 공통 5개, Gold 0건 · v6 1건) | `EVENT_EXAMPLE` 가족 간 사랑과 불화의 전개 (`positive`) |
| `U0003 / W0001 / R0005` 내 마음 마주하기 | 누락 `TOPIC_IDEA` (5/5/5, 공통 5개, Gold 1건 · v6 0건) · 과다 `ARGUMENT_INFORMATION` (5/5/5, 공통 5개, Gold 0건 · v6 2건) | `TOPIC_IDEA` 불안과 우울을 다루는 내용 (`neutral`) · `AUTHOR_STYLE` 불안과 우울을 설명하는 방식 (`positive`) |
| `U0004 / W0001 / R0003` 급류 | 누락 `EVENT_EXAMPLE` (4/5/5, 공통 4개, Gold 2건 · v6 1건) · 과다 `PERSON_CHARACTER` (5/5/5, 공통 5개, Gold 0건 · v6 1~2건) | `EVENT_EXAMPLE` 해솔과 도담이 헤어진 뒤 각자 다른 사람을 만난 사건 (`positive`) · `EVENT_EXAMPLE` 해솔과 도담의 개연성 없는 재회 (`negative`) |
| `U0004 / W0001 / R0005` 아몬드 | 과다 `PERSON_CHARACTER` (5/4/5, 공통 4개, Gold 1건 · v6 2건) · 과다 `TOPIC_IDEA` (4/4/4, 공통 4개, Gold 0건 · v6 0~2건) | `PERSON_CHARACTER` 윤재가 세상을 받아들이는 방식 (`positive`) |
| `U0004 / W0001 / R0006` 아몬드 | 과다 `TOPIC_IDEA` (4/4/4, 공통 4개, Gold 0건 · v6 0~2건) | `PERSON_CHARACTER` 윤재와 곤이의 감정 표현 방식 (`neutral`) |
| `U0005 / W0001 / R0004` 변신 | 과다 `AUTHOR_STYLE` (4/5/5, 공통 4개, Gold 0건 · v6 1건) | `PERSON_CHARACTER` 그레고르를 냉대하는 가족 (`neutral`) · `EVENT_EXAMPLE` 반복되는 냉대 장면의 전개 (`negative`) |
| `U0005 / W0001 / R0005` 팩트풀니스 | 누락 `TOPIC_IDEA` (5/5/4, 공통 4개, Gold 1건 · v6 0~1건) | `ARGUMENT_INFORMATION` 통계를 읽는 기준에 관한 설명 (`positive`) · `TOPIC_IDEA` 극단적 사례에 치우친 판단의 한계 (`positive`) |
| `U0005 / W0001 / R0007` 사피엔스 | 누락 `TOPIC_IDEA` (5/5/5, 공통 5개, Gold 1건 · v6 0건) · 과다 `ARGUMENT_INFORMATION` (5/5/5, 공통 5개, Gold 1건 · v6 2건) | `ARGUMENT_INFORMATION` 역사 현상을 하나의 틀로 묶는 주장 (`negative`) · `TOPIC_IDEA` 공유된 이야기와 제도가 협력을 가능하게 한다는 관점 (`positive`) |

### Reader Response

| 리뷰 | 반복 오답 | Gold 정답 전체 |
| --- | --- | --- |
| `U0001 / W0001 / R0003` 인간 실격 | 누락 `DISAGREEMENT` (5/5/5, 공통 5개) | `DISAGREEMENT` |
| `U0001 / W0001 / R0006` 살인자의 기억법 | 과다 `COGNITIVE_RESPONSE` (5/4/5, 공통 4개) | `[]` |
| `U0001 / W0003 / R0017` 어린 왕자 | 누락 `AGREEMENT` (5/5/5, 공통 5개) | `COGNITIVE_RESPONSE`, `AGREEMENT` |
| `U0003 / W0001 / R0001` 나는 나를 사랑해서 나를 혐오하고 | 과다 `COGNITIVE_RESPONSE` (4/5/5, 공통 4개) | `SELF_REFLECTION` |
| `U0004 / W0001 / R0003` 급류 | 누락 `DISAGREEMENT` (4/5/5, 공통 4개) | `DISAGREEMENT` |
| `U0004 / W0001 / R0005` 아몬드 | 누락 `SELF_REFLECTION` (4/5/5, 공통 4개) | `COGNITIVE_RESPONSE`, `QUESTION_CONFUSION`, `SELF_REFLECTION` |
| `U0005 / W0001 / R0005` 팩트풀니스 | 과다 `SELF_REFLECTION` (5/5/5, 공통 5개) | `AGREEMENT`, `APPLICATION_INTENTION` |
| `U0005 / W0001 / R0007` 사피엔스 | 과다 `APPLICATION_INTENTION` (4/4/4, 공통 4개) | `DISAGREEMENT`, `QUESTION_CONFUSION` |

## v5와 v6에서 추가로 반복된 오답

### Emotion

| 리뷰 | 반복 오답 | Gold 정답 전체 |
| --- | --- | --- |
| `U0001 / W0001 / R0001` 데미안 | 누락 `Interest` (0/5/5, 공통 5개) | `Interest` |
| `U0001 / W0001 / R0002` 인간 실격 | 누락 `Joy` (4/5/4, 공통 4개) | `Joy` |
| `U0001 / W0001 / R0006` 살인자의 기억법 | 누락 `Interest` (0/5/5, 공통 5개) | `Surprise`, `Interest` |
| `U0001 / W0003 / R0021` 파리 대왕 | 누락 `Interest` (0/5/4, 공통 4개) | `Interest` |
| `U0002 / W0001 / R0002` 인간 실격 | 누락 `Empathy` (0/4/5, 공통 4개) | `Fear_Anxiety`, `Empathy` |
| `U0002 / W0001 / R0003` 이기적 유전자 | 누락 `Surprise` (2/5/5, 공통 5개) | `Surprise`, `Interest` |
| `U0003 / W0001 / R0001` 나는 나를 사랑해서 나를 혐오하고 | 누락 `Sadness` (1/5/5, 공통 5개) | `Sadness`, `Disappointment_Boredom` |
| `U0003 / W0001 / R0003` 한라산의 눈물 | 누락 `Fear_Anxiety` (2/4/5, 공통 4개) | `Surprise`, `Fear_Anxiety` |
| `U0003 / W0001 / R0004` 우리의 여름에게 | 누락 `Empathy` (0/5/4, 공통 4개) · 과다 `Interest` (4/5/4, 공통 4개) | `Sadness`, `Empathy` |
| `U0003 / W0001 / R0007` 나는 오래된 거리처럼 너를 사랑하고 | 누락 `Interest` (1/5/5, 공통 5개) | `Joy`, `Interest` |
| `U0004 / W0001 / R0001` 급류 | 누락 `Joy` (3/5/5, 공통 5개) | `Joy`, `Fear_Anxiety`, `Empathy` |
| `U0004 / W0001 / R0002` 급류 | 누락 `Sadness` (2/4/4, 공통 4개) | `Empathy`, `Sadness` |
| `U0004 / W0001 / R0004` 급류 | 누락 `Empathy` (1/4/4, 공통 4개) | `Sadness`, `Empathy` |
| `U0004 / W0001 / R0006` 아몬드 | 누락 `Empathy` (0/4/5, 공통 4개) | `Interest`, `Empathy` |

### Aspect

| 리뷰 | 반복 오답 | Gold Aspect 전체 (`category` · 대상 · `sentiment`) |
| --- | --- | --- |
| `U0001 / W0002 / R0008` 내 언어의 한계는 내 세계의 한계이다 | 누락 `TOPIC_IDEA` (0/4/5, 공통 4개, Gold 1건 · v6 0건) | `AUTHOR_STYLE` 설명 방식 (`positive`) · `TOPIC_IDEA` 언어와 생각의 관계 (`neutral`) |
| `U0001 / W0002 / R0010` 내 언어의 한계는 내 세계의 한계이다 | 누락 `TOPIC_IDEA` (3/4/5, 공통 4개, Gold 1건 · v6 0건) · 과다 `ARGUMENT_INFORMATION` (4/4/4, 공통 4개, Gold 0건 · v6 0~1건) | `TOPIC_IDEA` 언어 (`neutral`) |
| `U0001 / W0002 / R0011` 군주론 | 과다 `ARGUMENT_INFORMATION` (2/5/5, 공통 5개, Gold 1건 · v6 2건) | `ARGUMENT_INFORMATION` 마키아벨리의 주장 (`positive`) · `EVENT_EXAMPLE` 역사적 인물 사례의 활용 (`positive`) |
| `U0001 / W0002 / R0014` 군주론 | 누락 `TOPIC_IDEA` (1/5/4, 공통 4개, Gold 1건 · v6 0~1건) | `TOPIC_IDEA` 운명과 인간의 행동의 관계 (`neutral`) · `ARGUMENT_INFORMATION` 운명에 능력과 준비로 대응할 수 있다는 주장 (`neutral`) |
| `U0001 / W0003 / R0015` 소송 | 누락 `TOPIC_IDEA` (2/5/5, 공통 5개, Gold 1건 · v6 0건) | `TOPIC_IDEA` 관료주의와 사법제도의 모순 (`neutral`) · `PERSON_CHARACTER` 이해할 수 없는 상황에 제대로 대응하지 못하는 주인공 (`neutral`) · `EVENT_EXAMPLE` 주인공이 이해할 수 없는 상황에 반복적으로 놓이는 전개 (`negative`) · `AUTHOR_STYLE` 등장인물들의 장황한 대화 (`negative`) · `AUTHOR_STYLE` 카프카 특유의 문체와 불명확한 전개 방식 (`negative`) |
| `U0001 / W0003 / R0019` 파리 대왕 | 누락 `PERSON_CHARACTER` (4/4/5, 공통 4개, Gold 2건 · v6 1건) · 누락 `TOPIC_IDEA` (4/5/4, 공통 4개, Gold 1건 · v6 0~1건) | `SETTING_CONTEXT` 문명사회와 격리된 외딴 섬 (`neutral`) · `EVENT_EXAMPLE` 소년들이 리더와 규칙을 정하며 섬 생활에 적응하는 과정 (`neutral`) · `TOPIC_IDEA` 소라가 상징하는 권력 (`neutral`) · `PERSON_CHARACTER` 리더의 자리를 탐내는 잭 (`neutral`) · `EVENT_EXAMPLE` 잭이 랠프의 무리에서 독립하여 새로운 집단을 형성하는 사건 (`neutral`) · `EVENT_EXAMPLE` 잭의 무리가 불을 훔치고 사냥하며 생활하는 과정 (`neutral`) · `PERSON_CHARACTER` 원초적이고 야만적인 특성을 드러내는 잭의 무리 (`neutral`) |
| `U0001 / W0003 / R0020` 파리 대왕 | 누락 `PERSON_CHARACTER` (3/4/4, 공통 4개, Gold 1건 · v6 0~1건) | `EVENT_EXAMPLE` 소년들이 멧돼지 사냥을 흉내 내며 폭력성을 드러내는 사건 (`neutral`) · `EVENT_EXAMPLE` 사냥 잔치에서 사이먼이 죽음을 맞이하는 사건 (`neutral`) · `AUTHOR_STYLE` 사이먼을 짐승으로 자연스럽게 바꾸어 서술하는 방식 (`positive`) · `TOPIC_IDEA` 권력욕과 목표에 대한 집착 (`neutral`) · `TOPIC_IDEA` 군중심리와 집단 속에서 표출되는 인간의 폭력성 (`neutral`) · `SETTING_CONTEXT` 문명사회와 격리된 섬에 미성숙한 소년들이 모인 환경 (`neutral`) · `EVENT_EXAMPLE` 안경과 불을 되찾으려던 돼지의 죽음 (`neutral`) · `EVENT_EXAMPLE` 잭의 무리가 랠프를 사냥하듯 포위하는 사건 (`neutral`) · `PERSON_CHARACTER` 힘의 논리에 따르며 대화가 통하지 않는 잭의 무리 (`negative`) · `TOPIC_IDEA` 사회질서와 문명에 의해 억제되는 인간의 야만성 (`neutral`) · `TOPIC_IDEA` 인간성의 본질과 인간적이라는 표현의 의미 (`neutral`) |
| `U0003 / W0001 / R0003` 한라산의 눈물 | 누락 `EVENT_EXAMPLE` (2/5/4, 공통 4개, Gold 1건 · v6 0~1건) · 과다 `AUTHOR_STYLE` (0/5/4, 공통 4개, Gold 1건 · v6 1~2건) | `EVENT_EXAMPLE` 역사적 사건에 대한 서술 (`neutral`) · `AUTHOR_STYLE` 궁금증과 긴장감을 유발하는 전개 (`positive`) |
| `U0003 / W0001 / R0004` 우리의 여름에게 | 누락 `EVENT_EXAMPLE` (2/5/4, 공통 4개, Gold 1건 · v6 0~1건) | `EVENT_EXAMPLE` 가족 간 사랑과 불화의 전개 (`positive`) |
| `U0004 / W0001 / R0007` 아몬드 | 과다 `AUTHOR_STYLE` (0/4/4, 공통 4개, Gold 0건 · v6 0~1건) | `PERSON_CHARACTER` 윤재가 관계 속에서 변화하는 모습 (`positive`) · `TOPIC_IDEA` 타인을 이해하려는 노력의 중요성 (`positive`) |
| `U0005 / W0001 / R0001` 1984 | 과다 `TOPIC_IDEA` (4/4/5, 공통 4개, Gold 0건 · v6 1건) | `SETTING_CONTEXT` 감시가 일상화된 사회적 배경 (`neutral`) · `EVENT_EXAMPLE` 후반부의 고통스러운 장면이 길게 이어지는 전개 (`negative`) |
| `U0005 / W0001 / R0002` 정의란 무엇인가 | 과다 `AUTHOR_STYLE` (4/4/5, 공통 4개, Gold 1건 · v6 2건) | `ARGUMENT_INFORMATION` 결과만으로 공정함을 판단하는 입장 (`negative`) · `AUTHOR_STYLE` 여러 철학자의 주장을 소개하는 구성과 반복되는 질문 (`mixed`) |
| `U0005 / W0001 / R0005` 팩트풀니스 | 과다 `ARGUMENT_INFORMATION` (4/5/4, 공통 4개, Gold 1건 · v6 1~2건) | `ARGUMENT_INFORMATION` 통계를 읽는 기준에 관한 설명 (`positive`) · `TOPIC_IDEA` 극단적 사례에 치우친 판단의 한계 (`positive`) |

### Reader Response

| 리뷰 | 반복 오답 | Gold 정답 전체 |
| --- | --- | --- |
| `U0001 / W0001 / R0003` 인간 실격 | 과다 `QUESTION_CONFUSION` (3/4/4, 공통 4개) | `DISAGREEMENT` |
