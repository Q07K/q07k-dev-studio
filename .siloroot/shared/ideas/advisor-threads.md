---
type: idea
status: 진행 중
created: 2026-12-15
related: [shared/requirements/advisor-threads.md, shared/ideas/study-dialogue.md, shared/decisions/inquiry-history.md, shared/requirements/study-dialogue.md]
---

# 한 노트에서 Advisor 대화를 주제별로 나누고 이어가기

- `shared/ideas/study-dialogue.md`의 후속 질문과 원고 복귀를 검토하다가 나온 아이디어

## 문제

- 같은 노트에서 질문한 내용이 한 화면에 누적돼 서로 다른 관심사가 섞임
- 사용자가 대화 삭제를 생각했으나 이전 질문을 다시 이어가기 어려워질 수 있다고 우려함
- v0.4.2는 화면에서 전체 대화를 보여 주고 요청할 때 같은 노트에서 답변이 있는 최근 문답 6쌍까지 전송함

## 검토 제안

- 노트 하나에 여러 대화를 보관하고 화면에는 선택한 대화 하나만 표시함
- 새 대화는 이전 문답 없이 시작함. 제목은 첫 질문으로 대신하고 사용자가 수정할 수 있게 함
- 기존 질문에서 갈라질 때는 선택한 문답과 출발 위치를 연결하고 그 문답만 새 대화의 시작점으로 사용함
- 원래 대화로 돌아오면 마지막 읽던 위치와 쓰던 질문을 복원함. 파생 대화의 답변은 원래 대화에 자동으로 합치지 않음
- 독립적인 설명을 직접 남길 때 별도 노트로 연결함. `shared/decisions/inquiry-history.md`의 탐구 순서 유지
- 이미 쌓인 기록은 원래 순서로 유지하고 필요한 문답에서만 새 주제로 이어감
- 보관과 영구 삭제를 구분함. 연결된 노트의 근거가 사라질 때 처리 방식은 미정

## 확인할 장면

- 같은 노트에서 서로 다른 두 대화를 오가며 이전 질문을 찾을 수 있는지 확인함
- 새 대화와 기존 대화의 전송 내용을 비교하고 다른 대화의 질문, 답변과 입력 초안이 섞이지 않는지 확인함
- 우선 범위는 `shared/requirements/advisor-threads.md`에 기록함
