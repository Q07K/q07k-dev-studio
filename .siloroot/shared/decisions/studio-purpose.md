---
type: decision
status: 확정
created: 2026-12-12
related: [shared/requirements/study-to-draft.md, shared/decisions/learning-habit.md, shared/decisions/studio-reading.md, shared/decisions/blog-studio-roles.md]
---

# 공부한 내용을 자기 말로 설명하고 판단의 근거를 보여 주기

- `shared/requirements/study-to-draft.md`에서 공부 기록을 공개 글로 발전시키려는 이유를 정리함

## 맥락

- Markdown 속성으로 관련 글을 추천하는 방법을 논의하다가 먼저 풀고 싶은 문제를 다시 확인함
- 개인 공부 기록을 다시 꺼내 보는 계기와 독자에게 이해의 깊이를 전할 기회가 모두 필요했음

## 정한 것

- 2026-12-12 사용자가 확인한 기술 블로그의 목적을 Tech Studio의 판단 기준으로 삼음

> 깊이 공부한 기술을 자신의 언어로 재구성하고, 문제를 바라보는 관점과 판단의 근거를 통해 개발자로서의 기본기를 보여준다.

## 근거

- 과거에 품었던 질문에 다시 답하면 현재 설명할 수 있는 부분과 더 확인할 부분이 드러남
- 독자는 글쓴이가 어떤 조건에서 무엇을 선택했고 왜 판단을 바꿨는지 따라갈 수 있음

## 역할 구분

- 2026-12-13 읽기와 탐색 범위 확장은 `shared/decisions/studio-reading.md`에서 정함
- 2026-12-14 두 제품의 역할과 독자 반응을 다시 학습에 활용하는 기준을 `shared/decisions/blog-studio-roles.md`에서 확정함
- SiloRoot는 공부하면서 생긴 질문, 답변과 검증 기록을 보관함

## 반영

- 첫 요구사항에 질문을 골라 한 편을 쓰는 흐름을 담음
- Windows v0.1에 자신의 답을 먼저 남기고 선택한 노트를 대조하며 원고로 옮기는 흐름을 구현함
- 그 판단을 평소에 쌓고 다시 사용하는 기준은 `shared/decisions/learning-habit.md`에서 정함
- 구현 기술, 동기화 서비스, 발행 자동화 여부는 이번 결정 범위에서 제외함
