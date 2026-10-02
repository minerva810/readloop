# ReadLoop

> 독서 기록과 독후감을 기반으로 사용자의 독서 취향을 분석하고,
> 다음 도서를 개인화 추천하는 AI 독서 기록 서비스

## Overview

ReadLoop는 사용자가 읽고 있는 책과 읽은 책을 관리하고,
독서 과정에서 작성한 독후감과 별점을 기반으로 독서 취향을 분석하는 서비스입니다.

사용자는 한 권을 다 읽은 뒤 한 번만 평가하는 것이 아니라,
책을 읽는 과정에서 여러 번 독후감을 기록할 수 있습니다.

ReadLoop는 이러한 기록을 누적하여 사용자의 선호·비선호·관심 주제를 분석하고,
갱신된 독서 취향을 기반으로 다음 도서를 추천합니다.


## Project Structure
```
ReadLoop/
├── frontend/
├── backend/
├── ai/
│   ├── analysis/
│   └── recommendation/
├── data/
├── docs/
└── README.md
```
---
## Core Features

### 1. 개인 서재

사용자의 도서와 독서 상태를 관리합니다.

- 읽을 예정
- 읽는 중
- 완독
- 현재 읽은 페이지
- 독서 진행률


### 2. 일일 독서 기록

독후감 작성 시 다음 정보를 함께 저장합니다.

- 도서
- 독후감
- 별점
- 현재까지 읽은 페이지
- 작성 시각

입력된 페이지는 해당 도서의 현재 독서 진행 상황에 자동 반영됩니다.

예:

총 400p 도서 A에서 160p까지 읽은 후 기록 작성
  → prev_page = 1 (default)
  → current_page = 160
  → progress = 40%

총 400p 도서 A에서 200p까지 읽은 후 기록 작성
  → prev_page = 160
  → current_page = 200
  → progress = 50%


### 3. AI 독후감 분석

누적된 독후감을 AI로 분석하여 사용자 독서 취향을 추출합니다.

주요 분석 대상:

- 선호 요소
- 비선호 요소
- 관심 주제
- 감성 / 감정
- 핵심 키워드
- 반복적으로 나타나는 독서 경향

분석 결과는 사용자에게 요약 형태로 제공하며,
가능한 경우 실제 독후감 원문과 근거를 연결합니다.


### 4. 누적 독서 취향 프로필

독후감이 일정 수 이상 누적되면 새 기록을 통합 분석합니다.

현재 설계 예시:

신규 독후감 7개
→ 통합 분석
→ 사용자 취향 갱신
→ 다시 신규 7개 누적

최소 분석 단위는 실험을 통해 조정할 수 있습니다. (default=7)

사용자 프로필 예시:

```json
{
  "preferred_topics": [
    "성장",
    "인간관계",
    "자아 탐색"
  ],
  "preferred_elements": [
    "인물 심리 묘사",
    "내적 갈등"
  ],
  "disliked_elements": [
    "느린 전개"
  ]
}
```

### 5. Overall Pipeline

```text
독후감 작성
      ↓
Reflection Analysis
      ↓
개별 독후감 분석 결과 저장
      ↓
신규 독후감 누적
      ↓
누적 독후감 통합 분석
      ↓
User Preference Profile 갱신
      ↓
User Preference Embedding
      ↓
Book Embedding Retrieval
      ↓
Top-K Candidate Books
      ↓
LLM Re-ranking
      ↓
Final Recommendation
      ↓
추천 이유 생성
```
