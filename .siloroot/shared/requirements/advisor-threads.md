---
type: requirement
status: 진행 중
created: 2026-12-15
related: [shared/issues/pin-session.md, shared/issues/quote-new-thread.md, shared/architecture.md, shared/ideas/advisor-threads.md, shared/roadmap.md, shared/decisions/studio-focus.md]
---

# 한 노트에서 질문별로 대화를 나누고 발행 준비 분리하기

## 문제

- 같은 노트에서 여러 관심사가 섞이고 새 질문에도 앞 대화가 포함됨
- 학습, 글쓰기, 공개 설정이 같은 화면에 늘어서서 본문에 집중하기 어려움

- 질문이 어느 구절에서 나왔고 왜 궁금했는지 다시 보려면 대화를 하나씩 열어야 함

## 목표와 비목표

- 새 대화는 이전 문답 없이 시작하고 대화를 바꿔도 쓰던 질문과 인용을 복원함
- 원고에는 쓰기와 질문에 필요한 동작만 남기고 독자가 풀 질문, 공개 제목, 태그, 썸네일은 발행 준비에 모음
- 기존 대화의 자동 분류나 삭제, 자동 이미지 생성과 자동 발행은 제외함

## 거쳐 온 길

- `shared/ideas/advisor-threads.md`에서 새 주제로 묻고 돌아오기부터 적용함
- `shared/decisions/studio-focus.md`에서 전송과 공개 경계를 정함

- `shared/issues/quote-new-thread.md`에서 새 대화로 넘어갈 때 인용을 유지하도록 수정함

## 결과

- Windows v0.5.0에서 대화별 전송, 임시 입력과 인용 복원, 이전 답변으로 복귀, 노트 메뉴와 발행 준비 분리를 구현함
- `shared/architecture.md`에 이전 버전 기록과의 호환 방식을 남김
- 모의 화면에서 새 질문과 선택 구절의 이전 문답 0쌍, 같은 대화 후속 질문, 답변 역순 도착, 새로고침 후 복원, 공개 제목 미리보기와 본문 이미지 및 썸네일 진입을 확인함
- 실사용 응답 시간은 측정하지 않음. Codex 요청마다 임시 세션을 시작하며 웹 검색을 사용할 수 있음
- Windows v0.5.1에서 학습 흐름에 구절별 질문과 직접 적은 이유를 모으고 본문에 질문 수를 표시함
- 질문에서 해당 문답으로, 구절에서 원문으로 이동함. 네 질문부터 구절, 질문, 이유 검색을 지원함
- 모의 화면에서 인용 이동, 다른 대화의 같은 구절 묶기, 이유 저장, 다시 열기, 원문 변경과 삭제, 작은 화면을 확인함
- Windows v0.5.2에서 `shared/issues/pin-session.md`의 대화 전환 문제를 고침. 대화가 하나면 숫자 클릭 한 번으로 이어서 질문할 수 있음
- Windows v0.9.0에서 문답 수와 사용량 차감 안내를 없애고 답변 대기 상태를 회전 아이콘으로 표시함. 이전 문답 전송 범위와 남은 한도 조회는 유지함
