---
type: decision
status: 확정
created: 2026-12-17
related: [shared/requirements/design-system.md, shared/decisions/studio-color-balance.md, shared/design/design-system-playground.md, shared/plans/design-system.md, shared/design/studio-design-system.md]
---

# Studio의 선택 배경과 강조색은 슬레이트로 정함

- `shared/requirements/design-system.md`의 브랜드 색을 두 테마에서 정함

## 맥락

- `shared/decisions/studio-color-balance.md`의 80:15:5 배색을 유지하고 선택 위치와 주요 동작을 구분할 색을 비교함
- 사용자가 청록색과 주황색보다 슬레이트 계열을 선호함

## 정한 것

- 2026-12-17 사용자가 그레이, 슬레이트, 블루 슬레이트 중 가운데 슬레이트를 선택함

| 역할 | 밝은 화면 | 어두운 화면 | 작업실 시안의 사용 예 |
| --- | --- | --- | --- |
| 선택 배경 | `#E2E8F0` | `#334155` | 현재 메뉴의 바탕 |
| 강조색 | `#475569` | `#CBD5E1` | Studio 로고의 `.dev`, 새 글 쓰기, Advisor 전송 버튼 바탕 |

## 근거

- 선택한 메뉴에는 주변과 가까운 명도의 바탕을 쓰고 주요 동작은 더 큰 명도 차이로 구분함
- 바깥 배경은 한 면으로 유지하고 본문과 인용문에 강조색을 반복하지 않음

## 반영

- `shared/design/design-system-playground.md`의 기본 팔레트 비교에서 두 역할의 값을 고정함
- v0.12.4부터 Studio의 로고 글자색과 버튼, 선택 배경에 적용함. `shared/plans/design-system.md`에 검수 결과를 기록함
- Blog와 공유하는 로고 원본은 유지함
