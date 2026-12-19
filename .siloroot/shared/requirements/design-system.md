---
type: requirement
status: 완료
created: 2026-12-17
related: [shared/roadmap.md, shared/decisions/design-system-workflow.md, shared/decisions/studio-color-balance.md, shared/decisions/studio-slate.md, shared/decisions/studio-base-palette.md, shared/decisions/studio-type-spacing.md, shared/design/design-system-playground.md, shared/plans/design-system.md, shared/decisions/product-brand.md, shared/requirements/editor-tools.md, shared/design/studio-design-system.md]
---

# Studio 디자인 시스템

- `shared/requirements/editor-tools.md`에서 인용문 시안을 비교한 경험을 Studio 전체로 넓히기로 함
- `shared/design/studio-design-system.md`에 정리한 기준을 v0.12.4와 개발용 Playground에 적용함

## 문제

- 2026-12-17 사용자가 현재 브랜드 색부터 원하는 느낌과 다르다고 밝힘
- 첫 비교에서 새 후보보다 기존 화면을 선호하고 브랜드 색을 화면 전반에 과하게 쓰는 점을 지적함
- 변경 전에는 로고, 버튼, 편집기에 주황색을 쓰면서 각각 다른 변수를 참조함
- 한 화면씩 고치면 다른 화면과 어두운 테마에서 어떤 차이가 생기는지 확인하기 어려움

## 목표와 비목표

- 브랜드 색과 전체 인상을 먼저 고르고 글자와 여백을 포함한 공통 기준을 정함
- 개발용 비교 화면인 Playground에서 후보를 직접 조절하고 실제 화면에 미치는 영향을 확인함
- 선택한 값을 디자인 토큰으로 관리함. 토큰은 글자색, 버튼 배경, 문단 간격처럼 쓰임에 이름을 붙인 공통 값임
- 기존 인용문의 명조체와 가운데 정렬은 해당 요소에만 적용함
- Studio 화면의 로고 글자색만 조절하고 Blog와 공유하는 원본은 유지함

| 항목 | 변경 전 | v0.12.4 적용 기준 |
| --- | --- | --- |
| 브랜드 색 | 로고 강조색은 밝은 화면 `#B74C27`, 어두운 화면 `#FFB08D`. 주요 버튼 배경은 양쪽 모두 `#B74C27` | Studio의 강조색은 슬레이트, 배색 비중은 80:15:5 |
| 색상 팔레트 | 따뜻한 회색 배경과 주황 계열 강조 | 두 테마 모두 뉴트럴 80%와 웜 그레이 20%, 상태색은 기존 차분한 색 |
| 타이포그래피 | Pretendard UI 15px, 본문 16px, 인용 19px 명조체 | 메뉴 14px, 본문 16px, 제목 28·24·20·16px, 인용 19px 명조체 |
| 간격 | 편집기와 패널마다 개별 값 사용 | 기본 4px 단위, 제목 위아래와 요소별 여백은 ‘균형 있게’ 기준 |

## 완료 기준

- `shared/decisions/product-brand.md`의 `sidebar-08` 기준에 따라 모든 배색 후보에서 사이드바와 상단 바의 배경이 이어지고 안쪽 작업 패널의 경계가 보임
- 동일한 예시를 두고 현재 디자인과 후보를 전환하고 조정한 값을 되돌릴 수 있음
- 홈, 작업실, Advisor에서 같은 역할의 요소가 같은 공통 기준을 사용함
- 밝은 화면과 어두운 화면에서 본문, 선택, 키보드 초점과 비활성 상태를 구별할 수 있음
- 좁은 창과 넓은 창에서 노트 재열기, 입력, 스크롤과 블록 이동이 유지됨
- 새 요소를 만들 때 어떤 토큰과 구성 요소를 쓰는지 사용 예시로 찾을 수 있음

## 거쳐 온 길

| 종류 | 문서 | 확인할 내용 |
| --- | --- | --- |
| 기존 결정 | `shared/decisions/product-brand.md` | Blog와 Studio가 공유하는 로고 |
| 기존 요구사항 | `shared/requirements/editor-tools.md` | 인용문과 편집기 동작 |
| 결정 | `shared/decisions/design-system-workflow.md` | 사용자와 Codex의 역할, 선택과 적용 순서 |
| 결정 | `shared/decisions/studio-color-balance.md` | 주조색, 보조색, 강조색의 비중과 사용 예 |
| 결정 | `shared/decisions/studio-slate.md` | 테마별 선택 배경과 강조색 |
| 결정 | `shared/decisions/studio-base-palette.md` | 뉴트럴과 웜 그레이의 혼합 비율 및 기본색 여섯 가지 |
| 결정 | `shared/decisions/studio-type-spacing.md` | 메뉴와 본문의 글자 크기, 줄 높이, 기본 간격과 예외 |
| 설계안 | `shared/design/design-system-playground.md` | 비교 화면, 조절 항목과 토큰 연결 |
| 설계 | `shared/design/studio-design-system.md` | 통합 기준, 구성 요소별 기본값과 기존 코드 대응표 |
| 구현 계획 | `shared/plans/design-system.md` | 작업 순서, 산출물과 검수 항목 |

## 결과

- 2026-12-17 진행 방식을 확정하고 비교 화면 설계안과 구현 계획을 작성함
- 2026-12-17 사용자가 Studio 배색 기준으로 80:15:5를 선택함
- 2026-12-17 사용자가 선택 배경과 강조색으로 슬레이트를 선택함
- 2026-12-17 사용자가 밝은 화면에서 뉴트럴 80%와 웜 그레이 20%를 선택함
- 2026-12-17 사용자가 버튼과 입력창의 상태 표현으로 ‘은은하게’를 선택함. 세부 값은 `shared/design/design-system-playground.md`에 기록함
- 2026-12-17 사용자가 성공·경고·오류에 ‘기존 차분한 색’을 선택함. 오류 안내에만 배경색을 넣기로 함
- 2026-12-17 사용자가 본문 16px, 줄 높이 1.5배를 선택함. 비교와 적용 범위는 `shared/design/design-system-playground.md`에 기록함
- 2026-12-17 사용자가 메뉴 14px와 4px 간격 기준을 선택함
- 2026-12-17 사용자가 메뉴와 본문에 기존 Pretendard를 유지하기로 함
- 2026-12-17 일반 메뉴 굵기 500, 본문 굵기 400, 공통 자간 -0.01em을 선택함. `shared/decisions/studio-type-spacing.md`에 기록함
- 2026-12-17 원고 제목 H1~H4의 크기와 굵기로 ‘균형 있게’를 선택함. `shared/decisions/studio-type-spacing.md`에 기록함
- 2026-12-17 제목 자간과 위아래 여백을 ‘균형 있게’로 확정함. 남은 항목도 같은 방향으로 정하고 통합 시안을 확인함
- 2026-12-17 `src/tokens.css`를 Studio와 개발용 Playground에 연결함. 실행 방법은 `shared/design/design-system-playground.md`에 기록함
- v0.12.4 실사용판 교체와 빌드 대조를 마침. 브라우저에서 예시 원고로 검증한 범위는 `shared/plans/design-system.md`에 기록함
- v0.12.15 실사용판에 공통 아이콘 기준을 적용함. `shared/decisions/ui-icons.md`
- v0.12.16 실사용판에 `shared/design/inquiry-icons.md`에서 확정한 탐구 아이콘 세 가지를 적용함
- v0.12.17 실사용판에 `shared/design/writing-study-icons.md`의 원고 피드백과 학습 메뉴 아이콘 적용
