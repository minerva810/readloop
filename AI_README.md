# ReadLoop AI

> ReadLoop의 독후감 분석 및 개인화 도서 추천을 담당하는 AI 모듈

## structure example
```
ai/
├── analysis/          \\독후감 분석 및 사용자 취향 추출
│   ├── data/
│   │   ├── raw/
│   │   ├── processed/ 
│   │   └── samples/   \\테스트용 소규모 데이터
│   ├── preprocessing/ 
│   ├── models/
│   ├── prompt/
│   ├── schema/
│   ├── scripts/
│   │   ├── 01_analysis.py    # 독후감 분석
│   │   ├── 02_aggregate.py   # 취향 프로필 집계
│   │   ├── 03_metrics.py     # 평가 지표 계산
│   │   ├── 04_evaluate.py    # 모델별 비교 보고서
│   │   └── __init__.py       # 번호 파일의 import 연결
│   └── README.md
│
├── recommendation/    \\사용자 취향 기반 도서 추천
│
└── AI_README.md
```

## 1. Overview

ReadLoop AI는 사용자가 작성한 독후감과 독서 기록을 기반으로
사용자의 독서 취향을 분석하고 개인화된 도서를 추천합니다.

AI 파트는 크게 두 영역으로 구성됩니다.

1. **Reflection Analysis**
   - 독후감 분석
   - 사용자 취향 추출
   - 누적 취향 프로필 갱신

2. **Book Recommendation**
   - 사용자/도서 임베딩 생성
   - 후보 도서 검색
   - LLM 기반 최종 추천 및 추천 이유 생성

---

## 2. Overall Pipeline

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

