---
type: issue
status: 해결
created: 2026-12-16
related: [shared/requirements/editor-tools.md]
---

# Windows 본문에서 Ctrl+Shift+Z로 다시 실행할 수 없음

- `shared/requirements/editor-tools.md`의 본문 편집 중 발견함

## 겪은 일

- Ctrl+Z로 취소한 작업을 Ctrl+Shift+Z로 복원할 수 없었음

## 원인

- Windows용 기본 다시 실행 조합은 Ctrl+Y임
- 키맵에 조합만 추가한 시험에서 Shift와 소문자 z가 함께 입력되면 이전 편집까지 취소되는 경우를 재현함

## 해결

- 본문에 초점이 있을 때 Ctrl+Shift+Z를 키맵보다 먼저 처리함. 한글 조합 중에는 가로채지 않음

## 다시 안 나게

- 모의 편집기에서 본문 입력, 제목 변환 후 블록 이동, 취소와 다시 실행을 확인함. Ctrl+Y와 끌어서 이동도 함께 확인함
