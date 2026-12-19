---
type: requirement
status: 진행 중
created: 2026-12-15
related: [shared/roadmap.md, shared/ideas/study-material.md, shared/decisions/learning-workspace.md]
---

# Studio에서 원문을 찾아 읽고 근거를 관리하기

- `shared/ideas/study-material.md`에서 다룬 첫 집필과 학습 흐름을 개선함

## 문제

- AI 답변과 출처가 섞이고 원문을 읽으러 다른 앱으로 이동하면 집중이 끊김

## 목표와 비목표

- 사용자가 입력한 공개 검색어와 HTTPS 주소를 Studio 자료 창에서 열고 확인한 원문 링크와 개인 메모를 보관함
- Advisor가 제시한 링크는 사람이 확인한 뒤 저장함. AI 답변 자체는 참고 자료로 등록하지 않음

## 거쳐 온 길

- 2026-12-15 사용자가 정한 우선순위는 `shared/decisions/learning-workspace.md`에 기록함

## 결과

- Windows v0.4에서 모의 화면에서 Advisor 링크를 확인하고 자료로 저장함. 실제 외부 사이트의 로그인, 팝업과 웹뷰별 동작은 미확인
