---
type: requirement
status: 진행 중
created: 2026-12-30
related: [shared/ideas/finish-one-article.md, shared/decisions/note-authorship.md, shared/requirements/topic-workspace.md, shared/requirements/desktop-advisor.md, shared/requirements/study-material.md, shared/architecture.md, shared/roadmap.md]
---

# 질문과 메모에서 한 편 쓰기

- `shared/ideas/finish-one-article.md`에서 검토한 문단 단위의 집필을 새 글과 기존 원고에 적용함

## 문제

- 빠른 메모와 대화 중 판단이 달라진 대목을 별도 학습 기록에 옮기지 않으면 글을 엮을 때 놓치기 쉬움
- 공식 문서가 뒷받침하는 범위와 작성자의 견해가 섞일 수 있음

## 목표와 비목표

- 새 원고 없이 기록을 골라 첫 문장부터 결론과 제목까지 직접 작성함
- 기존 글에서는 이어 쓸 문단을 선택함. 이전 본문과 원래 대화를 보존함
- 공식 설명과 출처를 확인한 뒤 본문에 포함할지 선택함. 가정과 실제 관찰을 구분함
- 원고 반영과 블로그 공개를 분리함. 기록 선택만으로 외부에 전송하거나 본문을 생성하지 않음

## 거쳐 온 길

| 종류 | 문서 |
| --- | --- |
| 아이디어 | `shared/ideas/finish-one-article.md` |
| 작성 범위 | `shared/decisions/note-authorship.md` |
| 구현 위치 | `shared/architecture.md` |

## 결과

- 새 글과 기존 원고에서 기록 선택, 근거 구분, 독자 미리보기와 비공개 저장을 제공함
- 모의 작업 공간에서 새 글 저장 전 재시작, 전송 범위, 기존 문단 사이에 추가, 버전 보존, 임시 저장과 원고 저장 실패 후 재시도를 확인함
- Windows v0.26.0 고정 실행 파일과 빌드의 SHA-256 일치를 확인함. 실행한 본창에서 기록으로 쓰기와 기록으로 이어 쓰기 버튼을 확인함
- 단위 검사 207개, 데스크톱 검사 36개와 집필 시나리오 통과. Rust 검사 46개 통과, 7개 제외함
- 실계정 Advisor 응답과 사용자가 직접 한 편을 마치는 경험은 확인 전임
