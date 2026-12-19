---
type: issue
status: 해결
created: 2026-12-15
related: [shared/decisions/studio-release.md, shared/requirements/editor-tools.md]
---

# Studio를 다시 열어도 줄 왼쪽에 블록 도구가 보이지 않음

- `shared/decisions/studio-release.md`의 고정 실행 파일 교체 과정에서 발생함

## 겪은 일

- v0.7.0을 빌드하고 종료 대기 도우미를 실행했으나 실제 실행 경로에 v0.6.0이 남음
- 원고의 왼쪽 여백과 추가 버튼, 이동 손잡이가 나타나지 않음

## 원인

- 대기 도우미의 PowerShell 환경에서 Get-FileHash 명령을 찾지 못해 교체 전에 중단됨
- 도우미의 대기 상태만 확인하고 교체 결과를 확인하지 못함

## 해결

- 저장 상태를 확인하고 앱을 정상 종료한 후 npm run postpackage로 기존 경로의 실행 파일을 교체함
- 빌드와 고정 경로의 SHA-256 일치 및 제품 버전 0.7.0 확인
- 기존 경로로 Studio를 열어 작성 중이던 노트와 블록 목록, 이동 메뉴를 확인함

## 다시 안 나게

- 종료 대기와 교체 완료를 구분함. 교체 후 고정 실행 파일의 버전과 빌드 일치 여부를 직접 확인함
