---
type: design
status: 확정
created: 2026-12-18
related: [shared/requirements/study-dialogue.md, shared/issues/advisor-first-reply.md]
---

# Advisor의 별도 노트 탐구 아이콘과 표시 시점

- `shared/requirements/study-dialogue.md`의 답변 아래에서 탐구 노트를 여는 동작을 비교함
- v0.12.4에서 GitBranch 버튼은 답변 대기, 부분 답변, 완료, 중단 상태에 모두 표시됨. 북마크는 완료 후에만 표시됨
- 모의 대화에서 답변 전에 탐구 패널을 열면 질문이 채워짐. 답변의 ‘별도 탐구 제안’은 뒤늦게 도착해도 열린 입력칸에 반영되지 않음
- 탐구 버튼은 질문과 이유를 확인하는 패널을 엶. 누른 즉시 새 노트가 생성되지는 않음

| 후보 | Lucide 아이콘 | 전달하는 의미 |
| --- | --- | --- |
| 1 | BookPlus | 새로운 탐구 노트를 추가함 |
| 2 | FileSymlink | 이 질문에서 다른 문서로 연결함 |
| 3 | NotebookPen | 노트를 작성하거나 편집함 |
| 4 | BookSearch | 주제를 더 조사함 |
| 5 | CopyPlus | 별도 문서를 추가함. 복제로 해석할 수 있음 |

- 2026-12-18 사용자가 3번 NotebookPen을 선택함. 16px 크기와 ‘별도 노트로 탐구’ 툴팁·접근성 이름을 유지함
- 해당 답변이 끝난 뒤에만 탐구와 북마크를 함께 표시함. 이전에 끝난 문답의 버튼은 유지함
- 첫 글자 전에는 진행 상태, 일부 답변 도착 뒤에는 본문과 중지 동작, 오류와 중단 시에는 질문 가져오기를 표시함
- Windows v0.12.5에 적용함. 모의 대화에서 완료 후 탐구 패널에 질문과 추천 이유가 함께 채워지는 것을 확인함
