---
type: decision
status: 확정
created: 2026-12-15
related: [shared/decisions/note-authorship.md, shared/requirements/study-dialogue.md, shared/requirements/article-images.md, shared/requirements/topic-workspace.md, shared/requirements/study-progress.md, shared/requirements/study-material.md, shared/requirements/study-keywords.md, shared/requirements/editor-tools.md]
---

# 첫 글 선택을 미루고 Studio에서 조사부터 정리까지 이어 가기

- `shared/requirements/study-dialogue.md`의 첫 사용 결과를 검토하면서 정함

## 맥락

- 글을 쓰다가 질문을 남기거나 근거를 확인할 때 집중이 끊기고 학습 결과를 돌아보기 어려웠음

## 정한 것

- 2026-12-15 사용자가 첫 글 주제를 정하기 전에 Studio 안에서 학습과 정리를 이어 가는 경험을 개선하도록 요청함
- 원문, AI의 설명, 비공개 학습 기록과 직접 쓰는 공개 본문을 구분함

## 근거

- 공부를 이어 갈 이유와 판단의 변화를 다시 찾을 수 있어야 함
- 공개할 수 없는 사례에서 배운 개념도 개인 자료 노출 없이 다시 공부할 수 있어야 함

## 반영

| 요청 순서 | 구현 범위 | 문서 |
| --- | --- | --- |
| 1, 3, 4 | 홈, 질문 분리, 본론 복귀와 독자에게 보여 줄 범위 | `shared/requirements/topic-workspace.md` |
| 2 | 성장 대시보드 | `shared/requirements/study-progress.md` |
| 5 | Advisor 실시간 답변 | `shared/requirements/study-dialogue.md` |
| 6, 7 | 원문 조사와 자료 창 | `shared/requirements/study-material.md` |
| 8 | 비공개 학습 키워드 | `shared/requirements/study-keywords.md` |
| 9, 12, 13, 14 | 제목, 슬래시, 선택 메뉴와 태그 | `shared/requirements/editor-tools.md` |
| 10, 11 | 썸네일 초안과 본문 이미지 | `shared/requirements/article-images.md` |

- v0.4에서 첫 구현을 진행함. 사용자가 실제로 집중할 수 있는지와 학습 효과는 미확인
