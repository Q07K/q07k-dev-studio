---
type: plan
status: 완료
created: 2026-12-17
related: [shared/requirements/design-system.md, shared/decisions/design-system-workflow.md, shared/decisions/studio-color-balance.md, shared/decisions/studio-slate.md, shared/decisions/studio-base-palette.md, shared/decisions/studio-type-spacing.md, shared/design/design-system-playground.md, shared/issues/block-handle-alignment.md, shared/issues/note-scrollbar.md, shared/design/studio-design-system.md]
---

# Studio 디자인 시스템 작업 순서와 검수

- `shared/requirements/design-system.md`의 완료 기준을 단계별로 확인함
- 역할은 `shared/decisions/design-system-workflow.md`, 비교 화면은 `shared/design/design-system-playground.md`를 따름

## 1. 브랜드 방향 비교

- [x] 현재 로고, 주요 버튼, 본문과 인용문의 기준값을 확인함
- [x] 사용자와 Codex의 역할을 정하고 Playground 설계안을 작성함
- [x] 현재 작업실의 밝은 화면과 어두운 화면을 같은 예시 노트로 준비함
- [x] 참고할 제품에서 색을 쓰는 위치와 면적, 본문을 강조하는 방식을 비교함
- [x] 내장 시각화 스킬로 현행 화면과 브랜드 방향 후보 3가지를 같은 크기로 보여 줌
- [x] 후보마다 본문 집중도, 선택 위치의 구분과 로고 인상을 비교하고 추천 이유를 제시함
- [x] 첫 비교에서 사용자가 기존 화면을 선호하고 브랜드 색의 과도한 사용을 피하고 싶다고 밝힌 점을 기록함
- [x] `shared/decisions/studio-color-balance.md`에 80:15:5 배색 기준과 로고, 선택 메뉴, 주요 동작의 강조 예를 기록함
- [x] 같은 작업실에서 컬러맵으로 강조색을 직접 바꿔 볼 수 있는 시안을 준비함
- [x] 밝은 화면과 어두운 화면의 선택 배경과 강조색을 `shared/decisions/studio-slate.md`에 기록함

## 2. Playground에서 공통 기준 조정

- [x] 슬레이트를 고정한 시안에서 기본 팔레트 세 가지와 테마별 색 조절, 초기화를 확인함
- [x] `shared/decisions/studio-base-palette.md`에 밝은 화면의 기본색 여섯 가지와 어두운 화면 시안을 기록함
- [x] 버튼과 입력창의 마우스 올림, 누름, 키보드 초점과 비활성 상태를 ‘은은하게’로 정함
- [x] 원고 저장 예시로 성공·경고·오류 색상 두 가지와 배경 강조 범위 세 가지를 두 테마에서 확인함
- [x] 성공, 경고와 오류에 ‘기존 차분한 색’을 선택하고 오류에만 배경을 강조함. 값은 `shared/design/design-system-playground.md`의 ‘저장 상태색 결정’에 기록함
- [x] 같은 원고로 본문 크기와 줄 높이 후보 세 가지를 준비하고 Advisor를 열고 닫아 비교함
- [x] 원고 본문과 일반 목록에 글자 크기 16px와 줄 높이 1.5배를 선택함
- [x] `shared/decisions/studio-type-spacing.md`에 메뉴 14px와 본문 16px, 4px 간격 기준과 예외를 기록함
- [x] 같은 원고에 Pretendard, SUIT, Noto Sans KR을 적용해 메뉴와 본문의 서체를 비교할 수 있게 함
- [x] 메뉴와 본문의 공통 서체로 기존 Pretendard를 유지하기로 함
- [x] Pretendard 굵기와 자간을 메뉴와 본문에서 따로 조절하는 시안을 준비함
- [x] 일반 메뉴 굵기 500, 본문 굵기 400과 공통 자간 -0.01em을 정함
- [x] 같은 원고에서 제목 H1~H4의 크기와 굵기를 단계별로 조절하는 시안을 준비함
- [x] 원고 제목 H1~H4의 크기와 굵기로 ‘균형 있게’를 선택함
- [x] 첫 줄과 문단 뒤에서 제목 자간과 위아래 여백을 조절하는 시안을 준비함
- [x] 원고 제목의 공통 자간과 단계별 위아래 여백을 ‘균형 있게’로 정함
- [x] 같은 혼합 비율을 쓴 어두운 화면의 기본 팔레트를 통합 시안에서 확인함
- [x] `shared/design/studio-design-system.md`에 제목, 본문과 UI의 글자 위계를 정리함
- [x] 여백, 모서리, 그림자와 아이콘의 기본값을 정함
- [x] 선택한 값과 기존 변수의 대응표를 만들고 밝은 화면과 어두운 화면의 예외를 표시함
- [x] 개발용 Playground에 현재 값과 후보 전환, 테마 전환, 값 조절과 초기화를 구현함

## 3. Studio에 적용

- [x] 공통 토큰을 정의하고 기존 버튼과 입력창부터 연결함
- [x] 메뉴, 대화상자, 툴팁과 편집기 블록에 적용하고 사용 예시를 남김
- [x] 홈, 작업실, Advisor에서 같은 구성 요소와 상태의 표현을 비교함
- [x] 시안과 실제 화면의 차이를 `shared/design/studio-design-system.md`에 기록하고 사용자가 선택한 방향과 일치하는지 확인함

## 4. 검수와 유지보수

| 조건 | 통과 기준 |
| --- | --- |
| 배색 후보 전환 | 로고 옆에서 상단 바와 창 버튼까지 배경이 이어지고 원고 모서리 바깥에서 색이 끊기지 않음 |
| 760px와 1240px 창, 밝은 화면과 어두운 화면 | 주요 동작이 잘리지 않고 본문과 보조 정보, 선택과 키보드 초점을 구분할 수 있음 |
| 패널 열기와 접기, 긴 원고 스크롤 | 원고 위치를 유지하고 노트 가장자리에서 스크롤할 수 있음. `shared/issues/note-scrollbar.md` |
| 긴 제목, 목록, 빈 줄과 여러 줄 인용이 있는 노트 재열기 | 첫 입력 전부터 손잡이와 커서가 같은 줄에 있고 클릭한 줄에서 입력됨. `shared/issues/block-handle-alignment.md` |
| 블록 이동, 실행 취소, 저장 후 재열기 | 이동과 복원이 정상이고 디자인 변경으로 Markdown 원문이 바뀌지 않음 |

- [x] 변경 전후 기준과 화면 검수 결과를 남김
- [x] 승인한 규칙과 예외를 공통 기준에 반영함
- [x] 화면 검수는 Playground와 자동 테스트를 재사용함. 별도 전용 스킬은 보류함

## v0.12.4 검수 결과

- 2026-12-17 개발 서버에서 테마별 색상, 제목 크기, 기준과 조절값 전환, 개별·전체 초기화를 확인함
- 작은 화면에서 Advisor가 Playground의 탭을 덮는 현상을 수정함. 760px에서 네 화면 전환을 재확인함
- 개발용 화면에서 메뉴, 키보드로 값 변경, 툴팁, 대화상자와 예시 오류 복구를 확인함
- 배포용 프런트엔드를 Chromium에서 실행함. Tauri 호출은 모의 저장소로 대체함. 사용자 노트와 실제 Advisor 연동은 사용하지 않음
- 760px와 1240px에서 밝은 화면과 어두운 화면의 상단 바, 사이드바, 원고와 Advisor에 가로 넘침이 없었음
- 두 너비에서 목록과 인용문 사이 빈 줄을 다시 열 때 첫 입력 전 손잡이 중심 오차가 0px임
- 긴 노트의 커서 복원, 블록 끌기와 키보드 이동, 실행 취소와 다시 실행, 표, 저장 실패와 재시도를 확인함
- `npm test` 84개 통과. Rust 릴리스 테스트 18개 통과, 외부 연동 등 기본 제외 5개
- `npm run package`로 Windows 실행 파일을 교체함. 원본과 `release/Q07K.dev Studio.exe`의 SHA-256 일치 및 버전 0.12.4를 확인함
- 배포용 JavaScript에 개발용 Playground 화면이 포함되지 않음을 확인함
