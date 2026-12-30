---
type: issue
status: 해결
created: 2026-12-30
related: [shared/requirements/desktop-advisor.md, shared/plans/desktop-advisor-qa.md]
---

# 위젯에서 질문을 보내면 답변이 끝날 때까지 대화가 비어 있음

`shared/requirements/desktop-advisor.md`의 동료에게 설명 화면에서 사용자가 발견함.

## 겪은 일

- 보낸 문장이 입력란에 남고 대화에는 대기 문구만 표시됨
- 다른 창으로 이동해도 대화창이 그 위에 남음

## 원인

- 본창이 위젯에서 시작한 요청의 답변 조각을 위젯으로 보내지 않았음
- 위젯은 전송이 끝난 뒤에만 대화 기록을 받아 표시함
- 창이 초점을 잃으면 원형 메뉴만 접었음

## 해결

- 전송과 동시에 질문을 말풍선에 표시하고 요청 번호가 같은 답변만 이어서 표시함
- 첫 조각을 바로 보내고 연달아 오는 조각은 최대 80ms 간격으로 모아 보냄
- 위젯 밖을 클릭하면 채팅창을 숨기고 전송과 입력 상태를 유지함

## 다시 안 나게

- `shared/plans/desktop-advisor-qa.md`에서 새 동료 대화와 기존 일반 대화를 나눠 검사함
