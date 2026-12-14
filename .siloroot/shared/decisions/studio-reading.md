---
type: decision
status: 확정
created: 2026-12-13
related: [shared/decisions/studio-purpose.md, shared/decisions/static-recommendations.md, shared/requirements/publication-management.md, shared/decisions/blog-studio-roles.md, shared/ideas/topic-reading-paths.md]
---

# Studio에서 Blog의 모든 읽기와 탐색 기능 제공

- `shared/decisions/studio-purpose.md`의 두 공간에서 읽고 쓰는 범위를 논의함

## 맥락

- 작성자도 나중에 자신의 글을 읽는 독자이며 Studio에서 가장 오래 머묾

## 정한 것

- 2026-12-13 사용자가 Studio에서 Blog와 같은 읽기 경험을 누리며 공부와 집필을 이어 가는 방향에 동의함

| 활동 | RAG를 읽는 중에 할 일 |
| --- | --- |
| 읽기 | 검색 결과가 답변 생성에 쓰이는 과정까지 한 편에서 이해 |
| 탐색 | 임베딩과 벡터의 원리, 서비스 설계와 백엔드·UX, Agent의 검색 판단 중 선택 |
| 작성 | 읽던 대목을 수정하거나 별도 글로 분리 |
| 학습 | 선택한 문단을 두고 질문한 뒤 같은 위치로 복귀 |
| 분석 | 이해에 빠진 근거, 이미 쓴 관련 글, 더 공부할 주제를 구분 |
| 발행 | 공개할 글을 검토하고 게시 후에도 내용과 주소를 관리 |

## 근거

- 핵심 설명과 선택적인 심화 주제를 구분하면 독자가 원하는 지점에서 읽기를 마칠 수 있음
- 문서가 없는 것만으로 작성자의 이해도를 판단할 수 없음

## 반영

- 발행 후 관리는 `shared/requirements/publication-management.md`에서 다룸
- 추천 전달 방식은 `shared/decisions/static-recommendations.md`에서 정함
- 여섯 활동의 화면 구성과 공통 독서 기능의 구현 순서는 미정
- 읽기와 탐색을 포함한 두 제품의 역할은 `shared/decisions/blog-studio-roles.md`에서 확정함
- 한 주제를 처음 배우거나 실무 경험에서 출발하는 탐색 사례는 `shared/ideas/topic-reading-paths.md`에서 검토함
