---
type: requirement
status: 진행 중
created: 2026-12-15
related: [shared/ideas/study-dialogue.md, shared/issues/question-entry.md, shared/issues/chat-reopen.md, shared/requirements/study-to-draft.md, shared/decisions/note-authorship.md, shared/architecture.md, shared/roadmap.md, shared/ideas/learning-agents.md]
---

# 글을 쓰다가 옆에서 AI에게 바로 묻기

- `shared/ideas/study-dialogue.md`의 대화와 글쓰기를 첫 집필 중단 사례에 맞춰 적용함

## 문제

- 홈에 자료 분류와 복습 질문이 함께 보여 새 글을 쓰거나 쓰던 글로 돌아가기 어려움
- 원고의 사실 관계를 확인할 때 질문을 등록해도 답을 받을 수 없었음

## 목표와 비목표

- 홈에서 마지막 원고 또는 빈 원고로 바로 진입함
- 질문만 입력하고 Enter로 전송함. 선택 구절은 요청할 때만 입력에 추가함
- 같은 원고에서 후속 질문을 이어 감. 답을 기다리면서 쓰거나 다른 원고로 이동할 수 있음
- 목표와 탐구 이유는 개인 메모에만 선택적으로 남김
- 개인 자료의 공개 가능성을 자동으로 판단하지 않음
- AI 답변은 원고에 자동으로 삽입하지 않음

## 거쳐 온 길

- 첫 집필에서 입력창과 질문 등록을 오해한 원인은 `shared/issues/question-entry.md`에 기록함
- 작성자와 AI의 역할은 `shared/decisions/note-authorship.md`를 따름

## 결과

- Windows v0.3에서 홈과 참고 자료, 혼자 복습을 분리함
- Windows 실행 파일과 NSIS 설치 파일을 빌드함. 프런트엔드 단위 테스트 14건과 Rust 기본 테스트 11건이 통과함
- Codex CLI로 공개 모델의 발표일 질문 한 건을 보내 약 12초 뒤 날짜와 공식 발표 URL을 수신함
- 모의 작업 공간에서 Enter 전송, 줄바꿈, 후속 질문, 전송 중 본문 수정, 원고 전환, 중지와 재입력, 구절 메모 가져오기, 다시 열기를 확인함
- 2026-12-15 첫 집필 체험에서 대화는 이어졌으나 AI가 글감 평가와 추가 질문을 반복해 첫 문단을 쓰기 어려웠다는 피드백을 받음
- 재검사에서 원고를 다시 연 직후 입력이 남는 현상은 `shared/issues/chat-reopen.md`에 기록함

## 첫 사용에서 해결되지 않은 일

- 질문에 답하는 기능이 생겼지만 대화에서 확인한 기술적 사실과 작성자가 직접 설명할 수 있는 범위를 구분하기 어려웠음
- 글감이나 목차를 받은 뒤에도 기술을 어떻게 배우고 검증하며 문장으로 옮길지 작성자에게 남았음
- 기술 글을 읽는 사람이 재현할 문제, 적용 조건과 한계가 필요함. 개인 경험을 회고하는 구성은 첫 글의 방향에서 제외함
- 관련 질문을 어디까지 따라가고 언제 본래 질문으로 돌아올지 돕는 역할은 `shared/ideas/learning-agents.md`에서 검토 중임
- 사용자가 직접 판단한 근거를 자기 말로 남기고 한 편을 마칠 수 있는지는 미해결임. 다음 버전이나 집필 주제는 정하지 않았음
