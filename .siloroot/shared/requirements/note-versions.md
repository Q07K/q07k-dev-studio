---
type: requirement
status: 진행 중
created: 2026-12-15
related: [shared/roadmap.md, shared/architecture.md, shared/decisions/note-versions.md, shared/issues/study-resume-context.md, shared/requirements/study-progress.md]
---

# 직접 쓴 노트에서 검토 질문을 발견하고 설명을 고치기

- `shared/decisions/note-versions.md`에서 정한 저장과 검토 순서를 편집기에 적용함

## 문제

- 쓰기 전에 모든 의문을 해결하려다 첫 설명을 남기지 못함
- 탐구 후 돌아갈 구절이나 이전 설명을 다시 찾기 어려움

## 목표와 비목표

- 제목이나 메모를 요구하지 않고 본문 한 줄부터 비공개 버전으로 저장함
- 저장과 검토를 분리하고 검토할 범위와 전송 여부는 작성자가 결정함
- 사용자가 고른 질문을 홈에서 다시 열고 직접 고친 설명을 이전 버전과 비교함
- 공개 글의 변경 이력, 자동 공개와 자동 본문 작성은 범위에서 제외함

## 거쳐 온 길

| 종류 | 문서 |
| --- | --- |
| 결정 | `shared/decisions/note-versions.md` |
| 재개 문제 | `shared/issues/study-resume-context.md` |
| 개인 기록 | `shared/requirements/study-progress.md` |

## 결과

- v0.6에서 노트별로 v1부터 순서대로 보관함. 제목과 본문이 같으면 연속해서 같은 버전을 만들지 않음
- 검토할 구절을 고르거나 저장한 본문 전체를 확인한 뒤 질문 하나를 요청함. 전송할 수 있는 길이를 넘으면 범위를 직접 줄임
- 검토한 구절이 바뀌어 위치를 찾을 수 없으면 저장된 원문과 지금 글을 비교함
- 모의 화면에서 저장 실패 후 재시도, 선택 구절 전송, 재시작 뒤 홈에서 대화 재개, 원래 문장 수정과 두 버전 비교를 확인함
- 실제 응답의 적절성과 학습을 지속하는 데 도움이 됐는지는 실사용 확인 전
