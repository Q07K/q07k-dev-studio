---
type: idea
status: 진행 중
created: 2026-12-12
related: [shared/requirements/study-to-draft.md, shared/design/offline-editor.md, shared/ideas/blog-pull-request.md, shared/requirements/blog-publishing.md, shared/decisions/static-recommendations.md, shared/ideas/publication-management.md]
---

# 검토한 원고와 이미지만 기술 블로그로 내보내기

- 2026-12-13 Studio 발행 구현 범위는 `shared/requirements/blog-publishing.md`에서 관리함
- 공개할 추천과 관계는 `shared/decisions/static-recommendations.md`, 발행 후 관리는 `shared/ideas/publication-management.md`에서 다룸

- `shared/requirements/study-to-draft.md`의 초안을 `shared/design/offline-editor.md`에서 편집한 뒤 독자에게 전달하는 방법

## 두 저장소의 역할

- Tech Studio는 로컬에서 원고를 작성하는 데스크톱 앱
- Tech Blog는 Markdown을 Eleventy로 빌드해 GitHub Pages에 게시하는 사이트
- 두 프로젝트의 배포 주기를 독립적으로 유지하고 Markdown과 이미지로 연결하는 안

## 현재 블로그가 읽는 정보

| 공개 속성 | 쓰이는 곳 |
| --- | --- |
| `title` | 목록과 본문의 제목 |
| `description` | 첫 요약과 검색·공유용 설명 |
| `date` | 발행일과 목록 정렬 |
| `topics` | 태그 목록과 검색 |
| `image` | 선택한 썸네일 파일 이름 |
| `updated` | 수정한 글의 실제 수정일 |

- 블로그 저장소의 `src/posts/`에는 공개할 Markdown만 전달
- 선택한 이미지 파일은 블로그 저장소의 `src/assets/`에 전달
- 노트 원문, 이해도, 비공개 메모, `sources`, 기기 경로는 내보낼 속성에서 제외

## 제안한 발행 흐름

1. 원고에서 공개할 본문과 첨부 파일 선택
2. 내보낼 Markdown의 속성과 본문, 이미지, 링크를 미리보기로 확인
3. 선택한 파일만 내보낸 뒤 블로그의 `npm test`로 빌드와 내부 링크 검사
4. 작성자가 변경 내용을 검토하고 게시를 선택하면 블로그의 기존 배포 절차 사용

- 본문에 직접 인용한 비공개 정보는 속성 필터로 제거되지 않으므로 원고 검토 필요
- 파일을 내보낸 뒤 앱에서 PR과 병합, 배포 상태를 관리하는 안은 `shared/ideas/blog-pull-request.md`에서 검토
