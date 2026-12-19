---
type: decision
status: 확정
created: 2026-12-12
related: [shared/decisions/studio-purpose.md, shared/requirements/study-to-draft.md, shared/design/offline-editor.md, shared/ideas/study-schedule.md, shared/ideas/study-progress.md, shared/requirements/study-progress.md]
---

# 실제 문제에 지식을 꺼내 쓰는 습관을 최우선으로 두기

- `shared/decisions/studio-purpose.md`의 설명과 판단 근거를 평소 어떻게 쌓을지 논의하며 나온 결정

## 맥락

- 프로젝트를 끝낸 후에도 당시 선택한 방법의 원리와 한계를 어디까지 스스로 설명할 수 있는지 확인하기 어려움
- 알고 있던 내용을 새로운 조건에서 꺼내 쓰고, 어떤 효과가 있었는지 보여 줄 기록이 필요함

## 정한 것

- 2026-12-12 사용자가 꾸준히 공부하는 습관을 만들고 도중에 그만두는 일을 최소화하는 것을 필수 조건으로 지정함
- 기능을 검토할 때 처음 시작하는 부담, 중간에 멈춘 뒤 돌아오는 부담, 다시 해 볼 이유를 우선 확인함
- 성장은 스스로 내린 판단과 그 근거, 다른 상황에 적용한 결과로 보여 주는 것을 목표로 함
- 2026-12-14 사용자가 학습에 대한 흥미와 꾸준함을 조회 수와 독자 반응보다 우선한다고 밝힘

## 버린 것

- 앱을 자주 열거나 글을 많이 발행한 사실만으로 이해도가 높아졌다고 판단하는 방식

## 근거

- 첫 답과 나중에 혼자 내린 판단을 비교하면 새로 설명할 수 있게 된 부분과 여전히 막히는 부분을 구분할 수 있음
- 블로그 글 한 편을 완성하기까지 여러 번에 나눠 생각하고 실험할 수 있어야 함
- 독자 반응을 얻는 일이 주목적이 되면 스스로 궁금해하던 문제에서 멀어지고 공부할 흥미를 잃을 수 있다는 사용자 우려

## 반영

- `shared/requirements/study-to-draft.md`에 지속과 재개 조건을 추가함
- `shared/design/offline-editor.md`에 짧게 시작하고 다시 이어 가는 시나리오를 제안함
- 일정과 성장 지표 후보는 `shared/ideas/study-schedule.md`, `shared/ideas/study-progress.md`에서 검토함
- Windows v0.1에 한 줄 기록과 재개, 이전 답 가리기, 활동 날짜 집계를 적용함. 장기 사용 검증과 알림 설정은 미실시
- Windows v0.2에 선택적인 목표, 미해결 질문을 둔 채 마무리하기와 편집 위치 복원을 적용함
- v0.4에서 직접 남긴 판단, 적용 사례와 활동 기록을 구분함. `shared/requirements/study-progress.md`
