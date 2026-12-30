---
type: issue
status: 해결
created: 2026-12-30
related: [shared/design/advisor-liquid-bezel.md, shared/plans/advisor-liquid-qa.md]
---

# 베젤에 원을 누르고 있으면 양쪽에 뾰족한 홈이 생김

`shared/design/advisor-liquid-bezel.md`의 접촉 동작을 `shared/plans/advisor-liquid-qa.md` 순서로 검사하다 발견함.

## 겪은 일

- 가상 화면 664×350px에서 가운데 원을 144Hz로 44프레임에 걸쳐 오른쪽 베젤에서 12px 떨어진 곳까지 밀고 그대로 누름
- 접촉 약 69ms 뒤에 원과 수면이 만나는 양쪽 윤곽이 서로 교차함. 곡선 하나를 192구간으로 나눠 다시 계산함. 중심에서 양쪽으로 약 25.3px 떨어진 두 교점이 각각 그 자리의 수면보다 3.07px, 3.06px 높음
- Chrome에서 같은 동작을 재생해 양쪽에 삼각형처럼 파인 배경을 확인함

## 원인

- `src/advisorMotion.ts`의 `bridgeOutline`에서 방울이 깊이 눌리면 목 높이가 0에 가까워짐
- `src/advisorMotionPreview.ts`의 `draw`에서 목과 몸통의 제어점에 서로 다른 비율로 파도 높이를 적용함. 목에서 몸통으로 넘어가는 곡선이 앞서 그린 밑부분을 가로지름

## 해결

- `src/advisorMotion.ts`의 `bridgeOutline`에서 목이 잠기면 밑부분부터 윗부분까지 폭이 줄어드는 윤곽으로 전환함
- `src/advisorMotionPreview.ts`에서 곡선 위의 점을 먼저 구한 뒤, 같은 높이의 점은 같은 거리만큼 뒤로 끌리게 함. 수면 높이에 따라 보정해도 깊이 순서가 바뀌지 않도록 보정 범위를 정함

## 다시 안 나게

- 같은 96가지 동작에서 수면보다 1px 이상 높은 교차가 나온 동작이 54개에서 0개로 줄어듦. Chrome에서도 오른쪽을 약 69ms 누른 장면을 대조함
- `tests/advisorContours.test.mjs`에서 여러 압력과 깊이에 걸쳐 잠긴 부분의 폭이 줄면서 머리까지 이어지는지 확인함
