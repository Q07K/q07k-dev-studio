---
type: idea
status: 진행 중
created: 2026-12-12
related: [shared/ideas/advisor-threads.md, shared/ideas/advisor-progress.md, shared/requirements/study-dialogue.md, shared/design/offline-editor.md, shared/ideas/study-schedule.md, shared/ideas/study-progress.md, shared/ideas/topic-workspace.md, shared/ideas/study-material.md, shared/ideas/learning-agents.md, shared/decisions/note-authorship.md, shared/ideas/desktop-advisor.md]
---

# AI와 공부하고 원고는 직접 쓰기

- 동료가 먼저 물어보고 작성자가 자신의 답에서 남길 구절을 고르는 흐름은 `shared/requirements/study-dialogue.md`의 v0.13.0에서 다룸

- 2026-12-15 원고 옆 대화부터 구현함. 범위와 결과는 `shared/requirements/study-dialogue.md`에 기록함
- 첫 답변을 기다리는 동안 검색 활동과 추론 요약을 보여 주는 방안은 `shared/ideas/advisor-progress.md`에서 검토함
- 다른 앱 위에 Advisor를 띄워 쓰는 방식은 `shared/ideas/desktop-advisor.md`에서 검토함

- `shared/design/offline-editor.md`의 첫 답 작성과 원문 대조 사이에 대화를 넣을지 논의하며 나온 아이디어

## 원하는 경험

- 공부하며 직접 쓰는 노트가 블로그 초안이 되는 원칙은 `shared/decisions/note-authorship.md`에서 확정함

- 앱 안에서 Codex 또는 Claude Code와 대화하며 모르는 원리부터 공부
- 스스로 설명하고 근거를 확인한 내용을 자기 말로 작성해 공개
- 사용자의 관점에서 가설을 발전시키는 역할과 독립적으로 검토하는 역할의 구분은 `shared/ideas/learning-agents.md`에서 검토함

## 첫 화면에서 해 보고 싶은 일

- 2026-12-13 사용자가 현재 Studio에서 문서 열람은 눈에 띄지만 공부하면서 기록하는 과정이 잘 보이지 않는다고 지적함
- 앱을 열면 AI와 질문을 주고받으며 공부하고 자기 말로 정리하는 일을 먼저 하고 싶다고 답함
- 현재 홈에서는 질문 하나를 남기면 입력칸이 사라지고 ‘오늘은 여기까지’가 먼저 표시됨
- 주제를 중심으로 대화와 집필을 함께 이어 가는 구성은 `shared/ideas/topic-workspace.md`에서 검토
- 교재의 한 대목을 골라 노트 옆에서 질문하고 근거 자료를 확인하는 방식은 `shared/ideas/study-material.md`에서 검토

### 시안에서 시험한 흐름

- 재배포 중 같은 주문이 두 번 저장된 사례에서 워커 로그를 보며 AI에 후속 질문을 하는 상황
- 대화 옆에서 떠오른 생각을 바로 메모하고 대화를 가린 뒤 혼자 설명하기
- 처음 생각과 대화 중 메모를 다시 열어 내 설명과 비교하기
- 다음에 확인할 질문을 남기고 이전 설명을 가린 채 다시 답하기
- 예시 대화로 화면 전환만 확인함. 실제 AI 연동과 앱 저장 방식은 미정

## 화면별 제안

| 상황 | 사용자가 하는 일 | AI가 맡을 일 |
| --- | --- | --- |
| 처음 공부할 때 | 모르는 개념과 예상 결과를 질문 | 개념 설명, 예시와 직접 해 볼 실험 제안 |
| 복습할 때 | 원문과 이전 대화를 가리고 첫 답 작성 | 답을 받은 뒤 빠진 조건을 한 번에 하나씩 질문 |
| 집필할 때 | 대화창을 닫고 직접 작성 | 요청한 문단에서 모호한 주장이나 근거가 빠진 곳 표시 |
| 막힌 부분이 생겼을 때 | 문단을 골라 질문 후 같은 위치로 복귀 | 반례와 확인할 자료 제시 |

## 예시

- 첫 답은 “워커를 따로 배포하니까 별도 서비스다”
- 후속 질문은 “배포만 따로 하고 같은 팀이 같은 데이터 규칙을 관리한다면 판단이 달라질까?”
- 사용자가 실험 결과나 설계 근거를 대조하고 판단을 유지하거나 고친 이유를 직접 작성
- 대화에서 남은 질문은 `shared/ideas/study-schedule.md`의 다음 복습 후보로 등록
- 도움 없이 답한 기록은 `shared/ideas/study-progress.md`에서 별도로 집계

## 같은 노트에서 주제가 달라질 때

- 대화를 지우지 않고 주제별로 이어 가는 제안은 `shared/ideas/advisor-threads.md`에서 검토함

## 구현 전 확인

- CLI 한 종류로 먼저 시험하고 대화 도중 취소, 재시작, 연결 실패 시 원고 보존 확인
- 사용자가 선택한 자료만 대화에 전달하도록 접근 범위 확인. 대화 도구에 원고 수정이나 발행 권한을 주지 않는 구성 검토
- 대화와 첫 답은 비공개로 분리하고 원고에 자동 삽입하지 않음
- 오프라인에서도 직접 답하기, 원문 대조, 편집과 저장은 가능하도록 구성
- AI 사용이나 검증 통과를 발행 조건으로 둘지 미정. 작성자가 최종 판단하는 방식 제안
