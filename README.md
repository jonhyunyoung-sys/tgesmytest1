# 5학년 2학기 과학 교과 평가 & 교과학습발달사항 생성 웹앱

2022 개정 교육과정 **초등학교 5학년 2학기 과학(아이스크림 미디어, 박일우 외)** 1~3단원을 범위로 하는 온라인 시험 웹앱과, 학생별 평가 결과를 바탕으로 **교과학습발달사항(2026 성취수준 및 특기사항)**을 생성하는 프로젝트입니다.

- **배포 저장소**: `https://github.com/jonhyunyoung-sys/tgesmytest1`
- **학생 응시 주소**: `https://jonhyunyoung-sys.github.io/tgesmytest1/`
- **교사 대시보드**: `https://jonhyunyoung-sys.github.io/tgesmytest1/#teacher`

## 주요 구축 데이터 및 문서

1. **선별·정제 평어 데이터베이스 (120문장)**
   - JSON: `data/comment-db.json`
   - 문서: `docs/01_평어_데이터베이스.md` (원본 평어 폴더 7개 파일 선별·제외 감사 결과 포함)
2. **성취기준 연계 평가 루브릭 (10개 성취기준 × 3수준 × 3범주)**
   - JSON: `data/rubric.json`
   - 문서: `docs/02_성취기준_평가_루브릭.md` (퇴계초 평가계획 `잘함/보통/노력 요함` 3단계 연계)
3. **평어·성취기준 기반 종합 문제은행 (60문항 · 5개 평가 세트)**
   - JSON: `data/question-bank.json`
   - 문서: `docs/03_과학_문제은행.md`
   - 구성: 객관식 30 · O/X 10 · 단답형 10 · 서술형 10 (기본 종합 평가 세트: 20문항 · 100점 만점)
4. **Google Sheets 백엔드 (방식 1)** & **하이브리드 평어 생성기 (방식 C)**
   - `google-apps-script/Code.gs`, `google-apps-script/SETUP.md`
   - `data/gpt-chatbot/instructions.md`, `data/gpt-chatbot/knowledge_science_summary.md`
