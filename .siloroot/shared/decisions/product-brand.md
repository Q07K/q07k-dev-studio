---
type: decision
status: 확정
created: 2026-12-13
related: [shared/decisions/repository-names.md, shared/decisions/settings-navigation.md, shared/requirements/design-system.md, shared/decisions/ui-icons.md]
---

# Q07K.dev 캐릭터와 글자색을 공유하는 Blog와 Studio

- `shared/decisions/repository-names.md`에서 정한 두 프로젝트의 화면 표기 논의

## 맥락

- 2026-12-13 사용자가 캐릭터와 Q07K.dev가 나란히 있는 로고를 두 제품에 적용하도록 요청함
- 두 제품의 기능 아이콘은 `shared/decisions/ui-icons.md`에서 정함

## 정한 것

- 기존 캐릭터와 굵은 Q07K, 주황색 .dev 조합을 공통으로 사용함
- 2026-12-17 사용자가 Studio의 `sidebar-08`을 고른 이유를 재확인함. 사이드바, 상단 바, 창 제어부와 패널 바깥 여백을 한 바탕으로 이어 안쪽 작업 영역에 시선이 머물게 함

## 근거

- 로고만 보고도 제품 간 관계와 현재 작업 중인 공간을 확인할 수 있어야 함

## 반영

- 화면에서 가는 사선 뒤에 Blog 또는 Studio 표시
- Studio 사이드바, 로딩 화면, 앱 아이콘과 Windows 배포 파일에 적용
- 2026-12-13 제품명이 두 번 보이지 않도록 시스템 창 제목은 작업 전환용으로 유지하고 화면에서는 별도 제목 표시줄을 제거함
- 창 버튼만 위로 올렸을 때 다른 요소와 떨어져 보인다는 의견을 반영함
- 높이 54px인 상단 바에서 로고, 탐색 경로, 저장 상태와 창 버튼의 세로 중심을 맞춤
- 2026-12-13 사용자 선택에 따라 창 제어 버튼까지 제목 표시줄 전체에 사이드바와 같은 배경색을 적용함
- 둥근 본문 패널은 제목 표시줄 아래에서 시작하고 닫기 버튼은 창 오른쪽 위 끝에 배치함
- 2026-12-13 Studio 사이드바에서 캐릭터가 반복되지 않도록 상단 로고만 유지함
- 하단에는 구분선 아래 톱니바퀴 아이콘과 ‘설정 및 프로필’을 한 줄로 표시하고 로컬 프로필 이름은 설정 화면으로 옮김
- 작업실과 설정에서 공통으로 유지할 사이드바 모양과 메뉴 전환은 `shared/decisions/settings-navigation.md`에 기록함
- 기존 원고 경로를 유지하도록 앱 식별자 `dev.q07k.techstudio` 유지
- 2026-12-17 v0.12.4에서 Studio 로고의 .dev에 슬레이트를 적용함. Blog와 공유하는 원본은 유지함. `shared/requirements/design-system.md`
- 배색 시안에서도 바깥 배경은 한 면으로 유지함. 사이드바 경계에 별도 색이나 세로 구분선을 넣지 않음
