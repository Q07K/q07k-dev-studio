---
type: requirement
status: 진행 중
created: 2026-12-13
related: [shared/requirements/blog-publishing.md, shared/decisions/blog-tools.md, shared/architecture.md, shared/roadmap.md, shared/decisions/learning-workspace.md, shared/requirements/editor-tools.md, shared/issues/body-image.md]
---

# 원고에서 썸네일과 본문 그림 만들기

- `shared/requirements/blog-publishing.md`의 공개 이미지 준비 과정에서 분리함

## 문제

- 그림을 만드는 도구와 공개 사이트를 분리하고 원고별 그림을 다시 선택할 필요가 있음

## 목표와 비목표

- 장면 설명과 그림 스타일로 썸네일과 본문 삽화 생성
- 공부 노트와 원고 전체의 자동 전송 제외

## 거쳐 온 길

- 도구 선택은 `shared/decisions/blog-tools.md`, 저장 위치는 `shared/architecture.md`에 기록함

## 결과

- 설정에서 Codex CLI 실행 파일 선택, 브라우저 로그인과 기능 확인 지원
- 편집기에서 모눈종이 썸네일과 본문 삽화 생성, PNG 가져오기와 Markdown 삽입 지원
- CLI 로그인, 세션별 PNG 처리, 모의 화면 확인. 실제 이미지 생성은 미실행

## Windows v0.4

- `shared/requirements/editor-tools.md`의 제목 또는 본문에서 추천받은 장면을 썸네일 초안으로 수정할 수 있음
- 구절이나 슬래시 명령에서 본문 이미지 도구를 열고 그림을 바로 확인함
- 삽입 단계 변경과 확인 범위는 `shared/issues/body-image.md`에 기록함
