---
type: roadmap
status: 사용 중
created: 2026-12-12
related: [shared/decisions/blog-studio-roles.md, shared/requirements/study-dialogue.md, shared/requirements/study-to-draft.md, shared/requirements/blog-publishing.md, shared/requirements/article-images.md, shared/requirements/publication-management.md]
---

# 로드맵

- 새 기능을 검토할 때 먼저 볼 기준은 `shared/decisions/blog-studio-roles.md`의 제품 목적과 역할
- 2026-12-15 이어서 볼 곳은 `shared/requirements/study-dialogue.md`의 첫 사용 결과임. AI 응답은 확인했으나 기술 학습과 집필로 이어지지 못함. 후속 구현 범위는 미정임

만들기로 정한 것만 올린다. 생각 중인 것은 아이디어(`shared/ideas/`)에만 둔다. 칸을 옮길 때 아이디어와 요구사항의 `status`도 맞춘다.

## 지금

진행 중. 요구사항 문서(`shared/requirements/`)가 있다.

| 기능 | 요구사항 | 상태 |
| --- | --- | --- |
| 홈에서 원고를 열고 글 옆에서 AI에게 바로 질문하기 | `shared/requirements/study-dialogue.md` | Windows v0.3 구현, 첫 사용에서 문답이 반복되고 집필 중단 |
| 구절에서 질문을 나누고 원고 마무리 후 같은 자리에서 이어 쓰기 | `shared/requirements/study-to-draft.md` | Windows v0.2 첫 집필 피드백을 받아 v0.3에서 구절 메모와 AI 질문 분리 |
| SiloRoot 공부 노트를 다시 읽고 오프라인에서 Markdown 초안 한 편 쓰기 | `shared/requirements/study-to-draft.md` | Windows v0.1 구현, 실제 글 한 편으로 사용성 확인 필요 |
| Codex CLI로 썸네일과 본문 이미지 생성 | `shared/requirements/article-images.md` | 구현 후 실제 생성 확인 대기 |
| GitHub CLI로 새 글 발행 | `shared/requirements/blog-publishing.md` | 테스트 글과 이미지 공개 확인 |

## 다음

곧 시작한다.

| 기능 | 관련 문서 |
| --- | --- |

## 나중

만들기로 했지만 때는 정하지 않았다. 아이디어 `status`는 `보류`.

| 기능 | 아이디어 |
| --- | --- |

## 완료

| 기능 | 요구사항 | 확인 범위 |
| --- | --- | --- |
| 공개 글 수정, 주소 변경과 공개 삭제 | `shared/requirements/publication-management.md` | Windows 로컬 구현과 모의 검증 완료, 실제 배포 미실시 |
