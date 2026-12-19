---
type: decision
status: 확정
created: 2026-12-15
related: [shared/decisions/settings-navigation.md, shared/ideas/desktop-updates.md, shared/roadmap.md, shared/issues/studio-release-stale.md, shared/conventions/studio-versioning.md]
---

# 공식 배포 전까지 같은 실행 파일로 Studio 열기

- `shared/decisions/settings-navigation.md`의 설정 영역에 실행 중인 앱의 버전을 표시하기로 함

## 맥락

- 버전별 실행 파일과 설치 파일이 쌓이면서 고정 경로에서 이전 앱이 실행됨

## 정한 것

- 2026-12-15 사용자가 Windows에서 release/Q07K.dev Studio.exe 한 파일을 계속 사용하기로 함
- 이전 버전 실행 파일과 사본을 남기지 않고 버전은 설정에서 확인함

## 근거

- 실행 경로를 바꾸지 않고 최신 로컬 빌드를 열 수 있어야 함

## 반영

- v0.4.1부터 npm run package로 빌드한 뒤 복사본을 검증하고 고정 경로에 교체함
- 설정 사이드바 하단에서 Tauri가 제공하는 앱 버전을 표시함
- 공식 배포 이후의 업데이트는 `shared/ideas/desktop-updates.md`에 남김
- v0.7.0 교체 실패와 실행 파일 확인 절차는 `shared/issues/studio-release-stale.md`에 기록함
- 메이저 버전 유지 규칙과 마이너·패치 구분 제안은 `shared/conventions/studio-versioning.md`에 기록함
