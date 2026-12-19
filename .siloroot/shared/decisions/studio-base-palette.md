---
type: decision
status: 확정
created: 2026-12-17
related: [shared/requirements/design-system.md, shared/decisions/studio-slate.md, shared/decisions/studio-color-balance.md, shared/design/design-system-playground.md, shared/plans/design-system.md, shared/design/studio-design-system.md]
---

# Studio 기본 팔레트는 뉴트럴 80%와 웜 그레이 20%를 섞어 구성함

- `shared/requirements/design-system.md`에서 다루는 바탕, 글자와 경계선의 색을 정함

## 맥락

- 사용자가 뉴트럴과 기존 Studio에 가까운 웜 그레이 사이에서 고민함
- `shared/design/design-system-playground.md`의 두 후보 이름을 가리고 같은 원고에서 혼합 비율을 조절함

## 정한 것

- 2026-12-17 사용자가 밝은 화면에서 A 20%, B 80%를 선택함. 해당 비교에서 A는 웜 그레이, B는 뉴트럴이었음
- 각 색의 빨강, 초록, 파랑 값을 채널별로 가중 평균하고 가장 가까운 정수로 반올림함
- 2026-12-17 남은 항목도 ‘균형 있게’로 정한 방향에 따라 어두운 화면은 같은 비율로 계산한 값을 기본으로 사용함

| 역할 | 밝은 화면 확정값 | 어두운 화면 기본값 |
| --- | --- | --- |
| 바깥 바탕 | `#F7F7F7` | `#1D1E21` |
| 원고 | `#FFFFFF` | `#17181B` |
| 보조 배경 | `#EBEBED` | `#2B2D31` |
| 경계선 | `#E0E1E3` | `#3A3C41` |
| 본문 | `#222429` | `#EDEEF1` |
| 보조 글자 | `#62656E` | `#B2B5BD` |

## 근거

- 밝은 화면에서 원고와 본문의 대비는 15.53:1임
- 어두운 화면에서 원고와 본문의 대비는 15.30:1임
- 보조 글자와 바깥 바탕, 원고, 보조 배경의 대비 중 최솟값은 밝은 화면 4.89:1, 어두운 화면 6.72:1임

## 반영

- `shared/decisions/studio-color-balance.md`의 80:15:5는 화면에서 각 색이 차지하는 시각적 비중임. 이번 혼합 비율은 기본색 여섯 개를 계산할 때만 사용함
- `shared/decisions/studio-slate.md`의 선택 배경과 강조색은 유지함
- 두 테마의 기본색을 `shared/design/studio-design-system.md`의 통합 시안과 v0.12.4의 공통 토큰에 반영함
