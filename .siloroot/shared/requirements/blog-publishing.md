---
type: requirement
status: 진행 중
created: 2026-12-13
related: [shared/ideas/blog-export.md, shared/requirements/article-images.md, shared/decisions/blog-tools.md, shared/architecture.md, shared/roadmap.md, shared/requirements/publication-management.md]
---

# Studio에서 새 글을 검토하고 블로그에 게시하기

- `shared/ideas/blog-export.md`의 공개 파일 선별과 게시 절차를 구현함

## 문제

- 공부 기록과 로컬 경로가 들어 있는 원고를 그대로 공개할 수 없음

## 목표와 비목표

- 글 주소, 요약, 태그, 썸네일과 본문을 검토한 뒤 새 글 게시
- 새 글로 기존 주소 덮어쓰기, PR 관리와 로컬 저장소 동기화 제외
- 발행한 글의 변경과 삭제는 `shared/requirements/publication-management.md`에서 별도로 관리함

## 거쳐 온 길

- 도구와 역할은 `shared/decisions/blog-tools.md`, 그림 준비는 `shared/requirements/article-images.md`에 기록함

## 결과

- 설정에서 Q07K 개인 저장소, 계정, workflow 권한과 Pages 연결 관리
- 첫 발행에는 사이트 구성 파일만 선별해 추가하고 예시 글 제외
- 공개 파일 검토 후 main에 한 커밋으로 게시. 검토 이후 내용과 원격 변경 시 중단
- GitHub 읽기와 첫 발행용 빌드 확인. 빈 블로그를 Pages에 배포한 뒤 Blog의 `main`에서 테스트 글과 이미지 게시 확인(`acfd1fc`)
