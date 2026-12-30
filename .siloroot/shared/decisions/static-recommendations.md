---
type: decision
status: 확정
created: 2026-12-13
related: [shared/decisions/studio-reading.md, shared/ideas/blog-export.md, shared/requirements/topic-reading-paths.md]
---

# Studio에서 검토한 AI 추천을 정적 데이터로 발행

- `shared/decisions/studio-reading.md`의 탐색 경험을 GitHub Pages에서 제공하는 방법

## 맥락

- 작성자는 비공개 노트까지 보며 빠진 설명과 연결 후보를 찾고 싶어 함

## 정한 것

- 2026-12-13 사용자가 Studio에서 AI로 미리 분석하고 검토한 결과를 Blog에 배포하는 방식에 동의함
- 작성자가 승인한 공개 글 사이의 연결과 추천 이유를 정적 데이터에 포함
- 비공개 문서의 제목, 경로, 요약과 연결 단서를 공개 결과에서 제외

## 근거

- 독자가 글을 읽을 때마다 모델을 호출하지 않고도 원리와 활용 사례로 이동 가능

## 반영

- `shared/ideas/blog-export.md`에 공개 범위 기준 연결
- v0.19.0에서 직접 연결한 공개 글의 주소를 정적 데이터로 발행함. `shared/requirements/topic-reading-paths.md`
- AI 추천 생성과 추천 이유 발행은 미구현
