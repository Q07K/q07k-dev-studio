---
type: decision
status: 확정
created: 2026-12-14
related: [shared/decisions/studio-purpose.md, shared/decisions/studio-reading.md, shared/decisions/learning-habit.md, shared/decisions/static-recommendations.md, shared/requirements/publication-management.md, shared/roadmap.md, shared/design/studio-responsibilities.md, shared/decisions/note-authorship.md, shared/requirements/studio-mrd.md]
---

# Q07K.dev Blog와 Studio의 목적과 역할

- `shared/decisions/studio-purpose.md`에서 정한 기술 블로그의 목적을 바탕으로 두 제품이 맡는 일을 구분함

## 맥락

- 공개 글을 내리는 방법을 논의하면서 원고를 보관하는 일과 독자에게 공개하는 일을 구분할 필요가 생김
- 작성자도 시간이 지난 뒤 자신의 글을 다시 읽고 다른 문제에 적용하는 독자임

## 정한 것

- 2026-12-14 사용자가 아래 역할을 두 제품의 큰 방향으로 확정함
- **Blog**는 공부한 과정과 결과를 공개하고 독자가 이해를 넓히며 작성자와 의견을 나누는 공간
- **Studio**는 작성자가 지식을 쌓고 검증하며 실제 문제에 적용하고 공유할 내용을 관리하는 공간

### Blog에서 독자가 얻는 것

| 역할 | 독자에게 제공할 경험 |
| --- | --- |
| 지식 공개 | 작성자가 공개한 기술 지식, 경험과 판단 근거를 한곳에서 확인 |
| 지식 전달 | 한 편만 읽어도 그 글이 던진 핵심 질문을 해결 |
| 지식 탐색 | 궁금할 때만 기초 원리, 다른 분야와의 관계, 실제 적용 사례로 이동 |
| 독자 소통 | 질문, 반례, 정정 의견과 적용 경험을 댓글로 공유 |
| 관심도 수집 | 독자가 어떤 주제를 읽고 어느 글로 이어 갔는지 파악할 단서 수집 |
| 지식 확산 | 검색, 공유 링크와 RSS로 필요한 글을 발견하고 다시 찾기 |

### Studio에서 작성자가 하는 일

- 작성자가 기존 도구에서 Studio로 옮길 이유와 학습 성과를 확인할 기준은 `shared/requirements/studio-mrd.md`에서 다룸
- 각 역할 안에서 해결할 질문과 기록의 경계는 `shared/design/studio-responsibilities.md`에서 검토함

| 역할 | 작성자에게 제공할 경험 |
| --- | --- |
| 학습 | 질문에서 출발해 자료를 읽고 실험하며 자기 말로 원리 설명 |
| 지식 관리 | 개념, 근거와 경험을 기록하고 필요에 따라 연결·분리·통합 |
| 지식 탐색 | Blog의 읽기와 탐색 기능을 모두 사용하고 비공개 기록까지 함께 탐색 |
| 분석과 검증 | 설명에 빠진 근거, 잘못 이해한 부분, 선택적으로 더 공부할 주제를 구분 |
| 글 작성과 관리 | 공부하며 자기 말로 쓴 노트를 블로그 초안으로 삼고 독자의 질문에 맞게 다듬기 |
| 발행 관리 | 공개할 범위와 주소를 정하고 게시한 글을 수정하거나 공개 취소 |
| 독자 피드백 활용 | 필요할 때 질문과 반례를 살펴 설명을 보완하고 이용 경향은 참고 자료로 활용 |
| 개인 성장 관리 | 이전 판단과 지금의 설명을 비교하고 다른 문제에 적용한 결과를 축적 |

## 근거와 판단 기준

- **학습 자체의 가치** — 공개할 계획이 없는 기록도 다시 찾고 활용할 수 있어야 함
- **독자의 선택** — 한 편에서 읽기를 마치거나 더 깊이 탐색할 수 있어야 함. 다른 글을 읽은 뒤 원래 대목으로 복귀할 수 있어야 함
- **공개 범위** — Studio에서 개인 기록과 공개본을 구분하고 Blog에는 작성자가 승인한 내용과 연결만 전달함
- **지속적인 개선** — 발행 뒤에도 질문과 새 근거를 바탕으로 원래 설명과 판단을 고칠 수 있어야 함
- **해석의 한계** — 조회 수와 이동 기록은 관심의 단서임. 이해도나 작성자의 성장 여부를 수치만으로 판단하지 않음

## 두 제품이 이어지는 예

1. Studio에서 RAG를 공부하며 검색 실패 사례와 실험 결과를 기록함
2. 작성자가 검색 결과가 답변에 쓰이는 과정을 한 편에 담고 공개할 심화 글을 골라 연결함
3. Blog에서 독자가 본문만 읽고 마치거나 임베딩의 원리, 서비스의 응답 대기 UX, Agent의 검색 판단을 따라감
4. 독자가 ‘검색 결과가 없을 때 사용자에게 무엇을 보여 줘야 하나요?’라는 댓글을 남김
5. 작성자가 Studio에서 사례를 다시 검토하고 원문을 보완할지, 새 글로 연결할지, 개인 실험으로 남길지 정함

## 반영

- 노트의 작성 주체와 AI의 지원 범위는 `shared/decisions/note-authorship.md`에서 정함

- 구현한 범위와 앞으로 만들기로 한 기능은 `shared/roadmap.md`에서 관리함
- 공개 취소와 원고 삭제의 구분은 `shared/requirements/publication-management.md`에 반영함
- 공통 독서 경험은 `shared/decisions/studio-reading.md`, 학습을 이어 가는 기준은 `shared/decisions/learning-habit.md`에서 다룸
- AI 추천은 `shared/decisions/static-recommendations.md`에 따라 Studio에서 검토한 결과만 정적 데이터로 내보낼 예정
- 이번 결정은 제품의 목적과 역할에 한정함. 메뉴 구성, 독자 반응을 Studio로 가져오는 방식과 구현 순서는 미정
