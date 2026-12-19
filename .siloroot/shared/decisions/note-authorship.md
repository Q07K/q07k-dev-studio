---
type: decision
status: 확정
created: 2026-12-14
related: [shared/decisions/note-versions.md, shared/requirements/study-to-draft.md, shared/design/studio-responsibilities.md, shared/ideas/study-dialogue.md, shared/ideas/learning-agents.md, shared/decisions/blog-studio-roles.md, shared/decisions/inquiry-history.md, shared/decisions/learning-workspace.md, shared/requirements/editor-tools.md]
---

# 공부하며 직접 쓰는 노트가 블로그 초안이다

- `shared/design/studio-responsibilities.md`의 학습과 집필이 어디서 이어지는지 논의하며 정함

## 맥락

- 사용자는 직접 생각을 정리해 쓴 내용이 오래 기억에 남고 실제로 활용한 지식이 더 오래 남는다고 경험함
- AI가 완성한 초안을 읽고 확인하는 과정에서는 스스로 설명을 구성할 기회를 잃는다고 느낌

## 정한 것

- 2026-12-14 사용자가 Studio에서 자신이 직접 쓰는 노트 자체를 블로그 초안으로 정의함
- 글을 쓰며 이해를 정리하는 과정이 학습의 핵심임. 발행 여부는 나중에 선택함
- 2026-12-14 사용자가 학습 도우미의 글감과 제목 추천을 허용함
- 노트 본문의 첫 문장부터 자신의 설명, 해석과 결론까지 작성자가 직접 씀
- 목차 없이 배운 내용과 생각을 먼저 자유롭게 쓸 수 있음
- 2026-12-14 사용자가 직접 쓴 노트를 바탕으로 목차를 추천받는 방식을 허용함

| 상황 | AI가 도울 수 있는 일 | 작성자가 직접 할 일 |
| --- | --- | --- |
| 탐구 | 학습 자료, 출처와 질문이 이어진 흐름 정리 | 무엇을 이해했고 어디에 의문이 남았는지 자기 말로 기록 |
| 글감 발굴 | 대화와 학습 기록에서 글로 발전시킬 만한 내용과 제목 후보 추천 | 글로 남길지 결정하고 주제와 제목 선택 |
| 구성 검토 | 작성한 대목을 묶어 목차를 제안하고 독자가 따라가기 어려운 부분과 분리할 주제를 짚음 | 본문에 남길 범위와 설명 순서를 정하고 빠진 내용을 직접 씀 |
| 검토 | 질문, 반례, 근거, 연관 지식 제안 | 근거를 판단하고 자신의 설명과 결론 작성 |
| 윤문 | 이미 쓴 표현을 의미가 유지되도록 다듬는 제안 | 원래 의도가 유지되는지 판단하고 반영 여부 결정 |

## 제외한 방식

- 대화와 학습 기록에서 AI가 노트나 블로그 초안을 대신 생성하고 작성자가 승인하는 흐름
- 윤문 과정에서 작성하지 않은 논거와 결론을 본문에 보충하는 방식
- 개인 노트를 완성한 뒤 별도의 블로그 초안을 새로 써야만 하는 절차

## 반영

- 학습 요구사항과 역할 설계, AI 문답 및 Advisor 아이디어에 반영함
- 기존 SiloRoot 참고 자료와 Studio에서 직접 쓰는 노트의 구분을 명시함
- 글감과 제목을 선택해도 AI가 본문을 자동으로 채우지 않음
- 작성 후 목차를 제안받는 흐름을 역할 설계와 Advisor 아이디어에 반영함
- 목차를 바꿀 때에도 본문에 남길 판단의 근거와 Studio에 보존할 기록은 `shared/decisions/inquiry-history.md`에서 정함
- 사고 흐름을 보여 주는 방법과 윤문의 세부 범위는 추가 논의 예정
- 2026-12-15 v0.4에서 제목 후보 선택과 직접 입력, 태그와 썸네일 장면 검토를 구현함. `shared/requirements/editor-tools.md`
- 저장 후에만 요청하는 검토와 버전 비교는 `shared/decisions/note-versions.md`에 기록함
