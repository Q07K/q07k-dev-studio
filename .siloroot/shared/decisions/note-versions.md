---
type: decision
status: 확정
created: 2026-12-15
related: [shared/decisions/note-authorship.md, shared/decisions/inquiry-history.md, shared/requirements/note-versions.md]
---

# 지금 아는 만큼 직접 남긴 뒤 원할 때 검토하기

- `shared/decisions/note-authorship.md`에서 정한 작성자와 Advisor의 역할을 글을 고치는 과정에 적용함

## 맥락

- 의문을 따라가며 배우는 재미가 있어도 현재 이해한 내용을 쓰기 전에 다음 탐구로 넘어갈 수 있음
- 대화 기록과 프로젝트 결과물만으로 작성자가 직접 설명할 수 있던 범위를 구분하기 어려움

## 정한 것

- 2026-12-15 사용자가 먼저 자기 말로 쓴 버전을 남기고 그 뒤에 검토와 탐구를 거쳐 다시 쓰는 흐름을 Studio에 요청함
- 처음 쓴 설명과 이후 설명의 차이를 실제 문장으로 확인함
- 탐구 중 생긴 질문을 남겨 두고 원래 글로 돌아올 수 있음
- Studio의 개인 버전과 블로그에 발행하는 본문을 별도로 관리함

## 버린 것

- 작성 중 자동으로 허점을 지적하거나 검토를 마칠 때까지 저장을 미루는 방식
- 노트의 내용과 결론을 AI가 작성하거나 버전 수로 성장을 평가하는 방식

## 근거

- 글을 다 쓸 때까지 탐구를 미루지 않고 새로운 의문이 생기더라도 고칠 문장을 먼저 확보함
- 공개 글에는 판단을 바꾼 계기를 직접 설명하고 필요한 심화 내용만 따로 연결함. `shared/decisions/inquiry-history.md`를 유지함

## 반영

- Windows v0.6에서 저장, 선택 검토, 대화 재개와 버전 비교를 구현함. `shared/requirements/note-versions.md`
