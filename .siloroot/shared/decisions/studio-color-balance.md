---
type: decision
status: 확정
created: 2026-12-17
related: [shared/requirements/design-system.md, shared/design/design-system-playground.md, shared/plans/design-system.md, shared/decisions/product-brand.md, shared/decisions/studio-slate.md, shared/design/studio-design-system.md]
---

# Studio 배색은 주조색 80, 보조색 15, 강조색 5를 기준으로 함

- `shared/requirements/design-system.md`에서 다루는 Studio 화면의 배색 기준을 정함

## 맥락

- 현재의 따뜻한 바탕은 유지하면서 본문과 주변 도구에 반복되는 브랜드 색을 줄이기로 함
- 같은 작업실 화면에서 60:30:10, 70:20:10, 80:15:5, 85:13:2를 비교함

## 정한 것

- 2026-12-17 사용자가 80:15:5를 선택함. 화면 전체에서 느껴지는 색의 비중을 판단할 때 사용하며 픽셀 면적을 맞추지 않음

| 역할 | 비중 | 작업실 시안의 예 |
| --- | --- | --- |
| 주조색 | 80 | 사이드바와 상단 바를 잇는 바깥 바탕, 원고 바탕 |
| 보조색 | 15 | 안쪽 패널의 경계, 코드 블록, Advisor 말풍선에 쓰는 중립색 |
| 강조색 | 5 | 로고의 `.dev`, 새 글 쓰기, 선택한 메뉴, Advisor 전송 버튼 |

## 근거

- `shared/decisions/product-brand.md`의 `sidebar-08` 구성에서 바깥 배경이 이어져야 원고와 Advisor의 안쪽 경계가 선명하게 보임
- 선택 위치와 주요 동작을 쉽게 찾으면서 원고 안의 목록 기호와 인용선은 중립색으로 유지할 수 있음

## 반영

- `shared/design/design-system-playground.md`에서 이 배색과 배치를 고정하고 강조색 후보를 비교함
- `shared/decisions/studio-slate.md`에서 확정한 선택 배경과 강조색을 Studio에 적용함. Blog 공통 로고 원본은 유지함
