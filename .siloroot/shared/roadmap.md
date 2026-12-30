---
type: roadmap
status: 사용 중
created: 2026-12-12
related: [shared/requirements/topic-reading-paths.md, shared/requirements/design-system.md, shared/decisions/studio-major-version.md, shared/requirements/codex-limits.md, shared/requirements/draft-info.md, shared/requirements/note-versions.md, shared/requirements/advisor-threads.md, shared/decisions/studio-release.md, shared/ideas/desktop-updates.md, shared/decisions/blog-studio-roles.md, shared/requirements/study-dialogue.md, shared/requirements/study-to-draft.md, shared/requirements/blog-publishing.md, shared/requirements/article-images.md, shared/requirements/publication-management.md, shared/decisions/learning-workspace.md, shared/requirements/topic-workspace.md, shared/requirements/study-progress.md, shared/requirements/study-material.md, shared/requirements/study-keywords.md, shared/requirements/editor-tools.md, shared/requirements/advisor-progress.md, shared/requirements/learning-timeline.md]
---

# 로드맵

- 공식 배포 전 실행 경로와 설정 버전 표시는 `shared/decisions/studio-release.md`를 따름
- 사용자가 v1.0.0 전환을 요청할 때까지 v0.x.y를 유지함. `shared/decisions/studio-major-version.md`

- 새 기능을 검토할 때 먼저 볼 기준은 `shared/decisions/blog-studio-roles.md`의 제품 목적과 역할
- 2026-12-15 첫 글 선택을 보류하고 Studio에서 학습과 정리를 이어 가기로 함. 14개 요청과 적용 범위는 `shared/decisions/learning-workspace.md`에 기록함

만들기로 정한 것만 올린다. 생각 중인 것은 아이디어(`shared/ideas/`)에만 둔다. 칸을 옮길 때 아이디어와 요구사항의 `status`도 맞춘다.

## 지금

진행 중. 요구사항 문서(`shared/requirements/`)가 있다.

| 기능 | 요구사항 | 상태 |
| --- | --- | --- |
| 질문과 메모에서 한 편을 쓰거나 기존 원고에 문단 추가 | `shared/requirements/write-from-records.md` | v0.26.0 두 작성 경로와 비공개 저장 구현, 실사용 확인 전 |
| Studio 창을 닫은 뒤에도 화면 가장자리에서 Advisor 사용 | `shared/requirements/desktop-advisor.md` | Windows v0.24.2에서 본창을 닫은 뒤 답변 자동 표시, 재시작 후 대화 복원, 상단 손잡이와 패널 표시를 확인함 |
| 계정 구독에 따른 Codex 한도 확인 | `shared/requirements/codex-limits.md` | v0.12.0 이중 링을 20px로 줄이고 상세 내역을 유지함 |
| 직접 쓴 버전에서 검토 질문을 찾고 탐구 전후의 설명 비교하기 | `shared/requirements/note-versions.md` | v0.6 모의 화면 확인, 실사용 확인 전 |
| 같은 노트에서 질문별로 대화를 나누고 글을 발행할 때 공개 정보를 준비하기 | `shared/requirements/advisor-threads.md` | v0.5.2 구절 숫자에서 대화 재개, 모의 화면 확인 |
| 학습 주제에서 질문을 따라 공부하고 여러 편의 글로 엮기 | `shared/requirements/topic-workspace.md` | v0.23.0에서 분리한 질문의 기록을 선택해 가져오기 제공. 학습 효과 미확인 |
| 글 관계도 편집과 공개한 글 이어 읽기 | `shared/requirements/topic-reading-paths.md` | Windows v0.19.0에서 공개 연결 편집 제공. 블로그 화면 배포 완료. 실제 글 발행 전 |
| 직접 남긴 설명과 판단의 변화를 살펴보기 | `shared/requirements/study-progress.md` | v0.15.0 첫 설명과 다시 쓴 설명 비교, 실사용 확인 전 |
| Studio에서 원문을 찾아 읽고 근거를 관리하기 | `shared/requirements/study-material.md` | v0.4 첫 구현, 실사용 확인 전 |
| 프로젝트 사례를 빼고 학습 키워드와 맥락만 다시 보기 | `shared/requirements/study-keywords.md` | v0.4 첫 구현, 실사용 확인 전 |
| 본문을 쓰면서 블록을 넣고 제목과 태그를 고르기 | `shared/requirements/editor-tools.md` | v0.12.3 큰 글자와 위아래 가로선으로 인용문 표시 |
| 원고의 생성, 수정, 마지막 작업과 삭제 시각 확인 | `shared/requirements/draft-info.md` | v0.7 원고 카드, 파일 정보와 휴지통 구현 |
| 글을 시작하고 원고 옆에서 AI에게 질문과 피드백 받기 | `shared/requirements/study-dialogue.md` | Windows v0.16.2에서 Advisor와 동료 대화 전환 시 원고와 입력창 배치 유지 |
| 구절에서 질문을 나누고 원고 마무리 후 같은 자리에서 이어 쓰기 | `shared/requirements/study-to-draft.md` | Windows v0.2 첫 집필 피드백을 받아 v0.3에서 구절 메모와 AI 질문 분리 |
| SiloRoot 학습 키워드로 시작해 오프라인에서 Markdown 초안 한 편 쓰기 | `shared/requirements/study-to-draft.md` | v0.4부터 키워드와 맥락만 표시함 |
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
| Studio에서 공식 버전을 확인하고 업데이트 설치 | `shared/ideas/desktop-updates.md` |

## 완료

| 기능 | 요구사항 | 확인 범위 |
| --- | --- | --- |
| 홈에서 가로 시간축으로 파생 질문과 본론 복귀 확인 | `shared/requirements/learning-timeline.md` | Windows v0.16.2에 선택한 기록의 팝오버와 노트에서 돌아올 때 선택 복원 반영 |
| Advisor 사고 요약과 웹 활동 실시간 표시 | `shared/requirements/advisor-progress.md` | v0.12.18 실제 원고 피드백 경로와 모의 화면 확인 |
| Studio 브랜드와 디자인 시스템 구성 | `shared/requirements/design-system.md` | v0.12.4 공통 토큰과 개발용 Playground 적용, 브라우저 모의 검수와 Windows 빌드 확인 |
| 공개 글 수정, 주소 변경과 공개 삭제 | `shared/requirements/publication-management.md` | Windows 로컬 구현과 모의 검증 완료, 실제 배포 미실시 |
