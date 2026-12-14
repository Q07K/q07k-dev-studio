---
type: requirement
status: 완료
created: 2026-12-13
related: [shared/ideas/publication-management.md, shared/decisions/studio-reading.md, shared/design/publication-management.md, shared/requirements/blog-publishing.md, shared/roadmap.md, shared/architecture.md]
---

# Studio에서 공개 글 수정, 주소 변경과 공개 삭제

- `shared/ideas/publication-management.md`의 발행 이후 관리 요청에서 시작함

## 문제

- 첫 발행 이후 배포 상태 조회와 주소 복사만 가능했음
- 원고 삭제와 공개 페이지 삭제를 혼동할 수 있었음

## 목표와 비목표

- 기존 발행 기록이 있는 원고에서 공개본 수정, 주소 이동, 공개 삭제와 재발행 지원
- 주소 변경과 삭제 시 로컬 미공개 수정분 보존
- 저장소 전체 동기화, 댓글 이전, 과거 커밋과 공유 이미지 삭제는 제외

## 거쳐 온 길

| 종류 | 문서 |
| --- | --- |
| 기존 새 글 발행 | `shared/requirements/blog-publishing.md` |
| 작성과 독서의 관계 | `shared/decisions/studio-reading.md` |
| 세 작업의 검토와 충돌 처리 | `shared/design/publication-management.md` |

## 결과

- Windows Studio에서 발행 관리 구현
- 2026-12-13 로컬 모의 환경에서 글 수정, 주소 중복, 검토 후 변경, 취소, 공개 삭제, 재시작 후 배포 조회와 재발행 확인
- 별도 Blog 복사본에서 수정, 이동, 삭제 상태별 빌드 및 테스트 통과
- 원격 전송과 실제 Pages 배포는 미실시
