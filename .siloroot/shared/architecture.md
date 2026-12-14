---
type: architecture
status: 사용 중
created: 2026-12-12
related: [shared/requirements/study-dialogue.md, shared/requirements/study-to-draft.md, shared/design/offline-editor.md, shared/requirements/article-images.md, shared/requirements/blog-publishing.md, shared/requirements/publication-management.md]
---

# 시스템 개요

- Windows v0.3에서 `shared/requirements/study-to-draft.md`의 편집기에 `shared/requirements/study-dialogue.md`의 원고별 AI 대화를 추가함

## 부품

| 부품 | 하는 일 |
| --- | --- |
| Tauri 2와 Rust | 단일 창 실행, 폴더 선택, Markdown 읽기, 저장과 복구 |
| React와 TypeScript | 공부 노트 분류, 질문과 기록, 검색, 원고 관리 |
| CodeMirror 6 | 원본 Markdown 편집, 단축키와 실행 취소 |
| React Markdown과 remark-gfm | 원문과 미리보기 표시. 원격 이미지와 HTML 실행 제외 |
| Codex CLI | 원고별 질문 응답과 `shared/requirements/article-images.md`의 그림 생성 |
| GitHub CLI | `shared/requirements/blog-publishing.md`의 저장소 확인, Pages 설정, 발행과 배포 상태 확인 |

## 흐름

- 기본 공부 폴더 또는 사용자가 선택한 폴더에서 Markdown을 읽고 YAML의 type이 study인 문서만 표시
- 노트는 읽기 전용. 질문과 원고에서 폴더와 상대 경로로 참조하며 연결이 끊기면 원고 내용은 보존
- 질문, 답변 이력, 임시 입력과 활동 날짜를 앱 전용 작업 폴더의 studio.json에 저장
- v0.3은 원고별 `studies`에 대화 목록 `chat`과 보내기 전 입력 `message`를 추가함
- `src/Chat.tsx`에서 전송할 때 질문과 답변을 받은 최근 대화 6쌍까지 Codex CLI에 전달함. 원고 본문과 자료 원문은 자동 전송하지 않음
- `src-tauri/src/integrations.rs`에서 임시 폴더에 읽기 전용 Codex 세션을 열고 웹 검색을 허용함. 요청 번호로 중지하며 150초를 넘으면 종료함
- v0.2는 같은 파일의 선택 속성 `studies`에 원고 ID별 목표, 질문과 상위 질문, 작성 중인 질문, 당시 구절, 답변, 시각과 커서 주변 문맥을 저장함
- `src/study.ts`에서 원문이 고유하게 일치하는지 확인함. `src/Editor.tsx`에서 본문에 점선을 표시하고 `src/StudyPanel.tsx`에서 질문과 마무리 화면을 관리함
- 이전 편집 위치의 앞뒤 문맥이 달라지면 같은 문맥을 찾아 이동함. 위치를 복원할 수 없으면 처음부터 열고 질문 원문은 유지함
- 원고마다 UUID 이름의 Markdown 파일 생성. YAML에 제목, 수정 시각, 참고 노트 경로를 기록
- 선택 속성 blog에 발행 입력값, 생성 이미지 목록, 선택한 썸네일과 발행 커밋 기록
- `shared/requirements/publication-management.md`에서 주소 변경과 삭제를 처리함. 공개 삭제 후에는 발행 기록 대신 삭제 커밋과 이전 주소를 저장함
- media 아래 원고별로 PNG 보관. CLI와 Blog 경로는 connections.json에 보관
- 입력 후 350ms 동안 추가 변경이 없으면 차례대로 저장. 창을 닫기 전에 남은 저장을 기다림
- 이전 내용의 해시가 다르면 덮어쓰기를 중단함. 직전 버전을 previous에 보관하고 같은 폴더에서 임시 파일을 교체
- 충돌 시 사용자가 선택하면 아직 저장하지 못한 내용을 recovery 아래 별도 폴더에 보관
- 원고 삭제를 확인하면 대기 중인 저장을 마치고 파일 해시를 확인한 뒤 원고를 `trash/<삭제별 UUID>/` 아래로 이동
- 이동에 성공한 뒤 원고 목록과 화면 이동 이력에서 해당 원고를 제외하고 마지막 편집 원고라면 재시작 시 열리지 않도록 처리

## 고칠 때

- 첫 화면과 편집 흐름은 `shared/design/offline-editor.md`에서 확인
- 파일 형식을 바꿀 때 기존 기록을 다시 열 수 있는지, 입력 중 저장과 외부 변경이 겹쳐도 보존되는지 확인
