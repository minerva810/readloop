# 문서 목록

루트 README를 제외한 설명 문서와 Markdown 평가 보고서는 이 폴더에서 관리합니다.
문서의 실행 명령은 별도 안내가 없으면 저장소 루트에서 실행합니다.

- [Backend mapping](Backend_mapping.md): API 실행, 요청·응답, 백엔드 저장 매핑, 오류 처리
- [분석 버전 관리](VERSION_HISTORY.md): ver.1 taxonomy1 → ver.2 taxonomy2 → ver.2.1 no_evidence
- [분석 실행](analysis/README.md)
- [RunYourAI 연동](analysis/README_RunYourAI.md)
- [모델 설정](analysis/configs/README.md)
- [샘플 데이터](analysis/data/samples/data_readme.md)
- [평가 실행](analysis/evaluation/README.md)
- [평가 MVP](analysis/evaluation/README_ReadLoop_Evaluation_MVP.md)
- [평가 보고서](analysis/evaluation/reports/)
- [추천·Q&A 코드 및 이식 검토](recommend/INTEGRATION_REVIEW.md)
- [Q&A 질문 생성·유형·fallback](qa/README.md)

기존 평가 보고서의 JSON·CSV는 `ai/analysis/evaluation/reports/`에 보존합니다.
새 평가 보고서는 평가 명령의 `--output docs/analysis/evaluation/reports/<실험명>`으로
저장하면 Markdown을 이 폴더 아래에서 관리할 수 있습니다.
