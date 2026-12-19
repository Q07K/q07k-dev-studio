---
type: design
status: 확정
created: 2026-12-17
related: [shared/requirements/design-system.md, shared/decisions/studio-type-spacing.md, shared/decisions/studio-base-palette.md, shared/decisions/studio-slate.md, shared/decisions/studio-color-balance.md, shared/design/design-system-playground.md, shared/plans/design-system.md]
---

# Studio 디자인 시스템 · 균형 있게

- `shared/requirements/design-system.md`에서 정한 기준을 Studio 화면에 적용할 때 참조하는 설계임
- 2026-12-17 사용자가 제목 간격을 포함한 나머지 항목도 ‘균형 있게’로 정함
- 이전에 선택한 값은 유지함. 개별 시안이 없던 항목의 수치는 Codex가 같은 방향에 맞춰 정한 기본값임
- 적용 범위는 Studio임. Blog와 공유하는 로고 원본은 유지함

## 원고와 화면 구성

| 항목 | 적용 기준 | 기준 문서 |
| --- | --- | --- |
| 바깥 바탕 | 사이드바와 상단 바를 한 면으로 이어서 안쪽 패널만 구분함 | `shared/decisions/studio-color-balance.md` |
| 기본색 | 두 테마 모두 뉴트럴 80%와 웜 그레이 20%를 사용함 | `shared/decisions/studio-base-palette.md` |
| 슬레이트 | Studio 로고의 .dev, 새 글 쓰기, 현재 메뉴와 전송 버튼에 한정함 | `shared/decisions/studio-slate.md` |
| 상태 | 버튼·입력창은 ‘은은하게’, 저장 상태는 ‘기존 차분한 색’, 오류에만 배경을 추가함 | `shared/design/design-system-playground.md` |
| 본문과 제목 | Pretendard를 사용함. 본문과 제목의 크기, 줄 높이, 굵기, 자간과 제목 여백을 따름 | `shared/decisions/studio-type-spacing.md` |

### 문단과 블록

| 요소 | 기본값 |
| --- | --- |
| 일반 문단 | 독립 문단 사이 8px, 같은 문단의 줄바꿈은 추가 여백 없음 |
| 목록 | 항목 사이 4px, 한 단계 들여쓰기 20px, 목록 기호는 보조 글자색 |
| 인용문 | 명조체 19px, 줄 높이 32px, 굵기 500, 자간 0, 가운데 정렬, 위아래 중립색 가로선 1px, 바깥 여백 각 16px, 선과 글 사이 12px |
| 코드 블록 | 고정폭 14px, 줄 높이 20px, 굵기 400, 자간 0, 바깥 여백 12px, 안쪽 위아래 12px와 좌우 16px |
| 표 | 14px, 줄 높이 20px, 머리글 굵기 600, 본문 400, 셀 위아래 8px와 좌우 12px, 경계선 1px |

- 제목과 문단 사이에는 제목 여백만 적용함. H2 뒤에 오는 문단은 8px, H4 뒤의 목록은 4px 간격임
- 제목끼리 또는 여백이 있는 두 블록이 맞닿으면 두 값 중 큰 값만 사용함
- 원고 첫 블록 위와 마지막 블록 아래에는 별도 블록 여백을 더하지 않음
- 사용자가 입력한 빈 줄은 보존함. 빈 줄을 사이에 둔 양쪽 블록에 문단 간격을 중복 적용하지 않음
- 편집기에서는 CodeMirror가 측정하는 줄 안에서 여백을 처리함. 손잡이와 커서는 위 여백을 제외한 첫 글줄 중앙에 맞춤

## 화면 글자와 구성 요소

- 기본 글꼴은 Pretendard, 자간은 -0.01em임

| 용도 | 크기 / 줄 높이 | 굵기 |
| --- | --- | --- |
| 대화상자 제목 | 20px / 28px | 600 |
| 패널 제목 | 16px / 24px | 600 |
| 선택 메뉴, 새 글 쓰기, 주요 버튼 | 14px / 20px | 600 |
| 일반 버튼, 입력 항목 이름 | 14px / 20px | 500 |
| 입력값, Advisor 답변, 설명 | 14px / 20px | 400 |
| 저장 상태, 날짜, 툴팁 | 12px / 16px | 500 |

| 요소 | 크기와 간격 | 모서리 반경 |
| --- | --- | --- |
| 일반 버튼, 입력창, 드롭다운 | 최소 높이 36px, 좌우 12px, 아이콘과 글자 사이 8px | 8px |
| 작은 버튼, 아이콘 버튼 | 최소 높이 32px, 아이콘 전용은 너비 32px, 전송과 최신 대화 이동 버튼은 원형 | 8px |
| 메뉴와 옵션 | 높이 36px, 좌우 8px, 행 사이 4px | 8px |
| 툴팁, 상태 표시 | 위아래 4px, 좌우 8px | 6px |
| 원고와 Advisor | 패널 사이 8px, 경계선 1px, Advisor 안쪽 12px | 12px |
| Advisor 말풍선 | 위아래 8px, 좌우 12px, 대화 사이 16px | 12px |
| 대화상자 | 안쪽 24px, 묶음 사이 16px, 버튼 사이 8px | 12px |

- 기본 아이콘은 16px, 큰 동작은 20px, 선 굵기는 1.75px로 맞춤
- 상시 패널은 그림자 없이 경계선만 사용함. 겹쳐 뜨는 메뉴와 대화상자에만 그림자를 적용함
- 메뉴 그림자는 `0 4px 12px`, 대화상자는 `0 8px 24px`임. 색은 밝은 화면 `#1E293B1F`, 어두운 화면 `#00000052`임

## 제품 코드와 연결

- v0.12.4부터 아래 역할을 `src/tokens.css`에서 정의함. 왼쪽은 적용 전 코드의 위치와 값임

| 기존 위치 | 연결할 역할 | 밝은 화면 | 어두운 화면 |
| --- | --- | --- | --- |
| `src/style.css`의 `--panel`, `--bg` | 바깥 바탕, 원고 | `#F7F7F7`, `#FFFFFF` | `#1D1E21`, `#17181B` |
| `--hover`, `--line` | 보조 배경, 경계선 | `#EBEBED`, `#E0E1E3` | `#2B2D31`, `#3A3C41` |
| `--ink`, `--sub`와 `--quiet` | 본문, 보조 글자 | `#222429`, `#62656E` | `#EDEEF1`, `#B2B5BD` |
| `.brand-domain`의 `--accent` | `--brand-wordmark` | `#475569` | `#CBD5E1` |
| 현재 메뉴의 배경과 글자 | `--selection-bg`, `--selection-fg` | `#E2E8F0`, `#1E293B` | `#334155`, `#FFFFFF` |
| `src/ui.tsx`의 `--rust`와 흰 글자 | `--action-primary-bg`, `--action-primary-fg` | `#475569`, `#FFFFFF` | `#CBD5E1`, `#1E293B` |
| `:focus-visible`의 `--accent` | `--focus-ring`, 두께와 간격 각 2px | `#64748B` | `#94A3B8` |
| `src/liveMarkdown.css`의 `.mdTask`, `.mdBullet` | 체크박스, 일반 목록 기호 | 강조색, 보조 글자색 | 강조색, 보조 글자색 |
| `.mdHeading`, `.mdH1`~`.mdH4` | 단계별 글자와 간격 | 원고 제목 기준 | 밝은 화면과 동일 |

- 기존 `--accent` 사용처 중 오류는 오류색, 목록 기호는 보조 글자색으로 분리함
- 주요 버튼 글자 대비는 밝은 화면 7.58:1, 어두운 화면 9.85:1임. 선택 메뉴는 각각 11.87:1, 10.35:1임
- 통합 시안에서 320px, 560px, 736px, 1024px 너비와 두 테마, Advisor 열기와 접기를 조합해 제목 여백과 가로 넘침을 확인함
- 시안의 단계 표시와 여백 색칠은 비교 전용임. 실제 편집기에는 별도 노트 제목, 원고의 블록 손잡이와 패널 전환을 유지함
- 입력한 빈 줄은 원고의 한 줄로 유지함. 읽기 화면의 독립 문단에 문단 간격을 적용함
- 실제 앱의 적용 및 편집 검수 결과는 `shared/plans/design-system.md`에 기록함
