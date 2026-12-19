---
type: idea
status: 보류
created: 2026-12-15
related: [shared/decisions/studio-release.md, shared/roadmap.md]
---

# GitHub Releases를 기준으로 Studio 안에서 업데이트하기

- `shared/decisions/studio-release.md`의 로컬 실행 방식 이후에 사용할 공식 배포 방법

## 원하는 경험

- 2026-12-15 사용자가 공식 버전 배포 이후에 앱 안에서 새 버전 확인과 설치를 지원하길 요청함
- 현재 버전과 GitHub Releases의 공식 버전을 비교하고 변경 사항을 확인한 뒤 설치함
- 원고와 학습 기록을 보존한 채 새 버전으로 복귀함

## 남은 일

- 공식 배포 시점에 배포 서명, 설치 패키지 검증과 실패 시 복구 절차를 설계함
- 현재 로컬 빌드는 업데이트를 조회하거나 설치하지 않음
