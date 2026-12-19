---
type: architecture
status: 사용 중
created: 2026-12-12
related: [shared/requirements/codex-limits.md, shared/requirements/draft-info.md, shared/requirements/note-versions.md, shared/requirements/advisor-threads.md, shared/requirements/study-dialogue.md, shared/requirements/study-to-draft.md, shared/design/offline-editor.md, shared/requirements/article-images.md, shared/requirements/blog-publishing.md, shared/requirements/publication-management.md, shared/decisions/learning-workspace.md, shared/requirements/topic-workspace.md, shared/requirements/study-progress.md, shared/requirements/study-material.md, shared/requirements/study-keywords.md, shared/requirements/editor-tools.md, shared/decisions/studio-window.md]
---

# 시스템 개요

- Windows v0.4의 학습 흐름과 적용 범위는 `shared/decisions/learning-workspace.md`에 기록함

## 부품

| 부품 | 하는 일 |
| --- | --- |
| Tauri 2와 Rust | 단일 창 실행, 폴더 선택, Markdown 읽기, 저장과 복구 |
| React와 TypeScript | 공부 노트 분류, 질문과 기록, 검색, 원고 관리 |
| CodeMirror 6 | 원본 Markdown 편집, 단축키와 실행 취소 |
| React Markdown과 remark-gfm | 읽기용 문서와 Advisor 답변 표시. 원격 이미지와 HTML 실행 제외 |
| Codex CLI | 원고별 질문 응답과 `shared/requirements/article-images.md`의 그림 생성 |
| GitHub CLI | `shared/requirements/blog-publishing.md`의 저장소 확인, Pages 설정, 발행과 배포 상태 확인 |

## Windows v0.12.13

- `src-tauri/src/window_placement.rs`에서 기본 창을 닫을 때 크기와 위치를 저장하고 앱 시작 시 복원함. `shared/decisions/studio-window.md`

## Windows v0.12.8

- `src/Chat.tsx`에서 질문 입력을 시작하면 인자 없이 `prepare_chat`을 호출함. `src-tauri/src/advisor/standby.rs`가 준비 중이거나 준비를 마친 빈 세션 하나를 관리함
- `ask_codex`에서 일반 문답과 원고 피드백만 같은 CLI 경로의 빈 세션을 가져옴. 전송 후에는 요청이 세션을 소유하고 완료·오류·중단 시 프로세스를 종료함

## Windows v0.12.6

- `src-tauri/src/advisor.rs`에서 초기화, 세션 준비, 추론과 검색의 시작·종료, 본문 조각을 요청별 Tauri 채널로 전달함
- `src/advisor.ts`에서 수신 시점을 측정하고 종료 후 문답의 `timing`에 경과 시간을 저장함. 화면 동작은 `shared/requirements/study-dialogue.md`에 기록함

## Windows v0.9

- `shared/requirements/codex-limits.md`의 한도 조회는 Advisor와 같은 CLI에서 별도 앱 서버 세션을 열어 `account/read`와 `account/rateLimits/read`만 요청함
- 계정 ID와 이메일을 제외하고 표시할 항목만 화면에 전달함. Advisor와 설정이 메모리에서 조회 결과를 공유하고 연결을 바꾸면 이전 응답을 폐기함

## Windows v0.8

- `shared/requirements/editor-tools.md`의 작성 화면을 하나로 통합함. CodeMirror의 Markdown 구문 트리를 따라 문법 기호만 가리고 본문을 직접 편집함
- 서식과 체크박스는 원본 Markdown 위치를 기준으로 변경함. 구절 대화, 버전, 블록 이동과 실행 취소가 같은 문서를 사용함
- 글자 수와 소제목 수는 발행 준비에서 확인함

## Windows v0.7

- `shared/requirements/editor-tools.md`의 줄 도구는 CodeMirror 위에 표시함. 블록 이동 시 Markdown 구조를 읽고 변경 구간을 한 번에 교체함
- `shared/requirements/draft-info.md`에 따라 원고 머리말에 created와 updated, 비공개 학습 기록에 workedAt을 저장함
- 삭제 시 원고마다 별도 폴더에 deleted-at을 기록함. list_trash는 휴지통의 UUID 폴더 안 원고의 머리말과 삭제 시각만 반환함

## Windows v0.11.0 원고와 피드백 연결

- `shared/requirements/study-dialogue.md`의 항목별 검토에서 원본 답변은 유지하고 `src/feedback.ts`로 제목과 구절을 분리함
- 응답 대기 중에는 feedbackLines로 원고의 줄 위치를 추적함. 응답을 받으면 당시 버전에서 한 곳에만 일치하는 구절을 feedbackLinks로 남기고 줄 기록을 제거함
- 편집 후 위치는 `src/passageTracking.ts`에서 갱신함. 원문이 사라진 링크는 다른 곳에서 다시 찾지 않음
- 확인한 항목의 순번은 feedbackDone에 보관함. 링크와 확인 상태는 공개 원고와 후속 질문에 포함하지 않음

## Windows v0.10.0 원고 피드백

- `shared/requirements/study-dialogue.md`의 원고 피드백 요청에서만 제목과 본문을 manuscript로 따로 보냄. 합계 16,000자까지 허용함
- 최근 문답 최대 6쌍과 질문은 일반 대화 기준을 따름. 후속 질문에 manuscript를 자동 첨부하지 않음
- 전송 전에 버전과 문답을 저장하고 실패하면 전송하지 않음. 마지막 버전과 동일하면 번호를 재사용함
- 문답의 feedbackVersion으로 당시 원문에 연결함. 버전 메모와 별도 자료는 첨부에서 제외함

## Windows v0.6

- `shared/requirements/note-versions.md`에 따라 편집기의 버전 패널에서 직접 저장한 제목, 본문, 시각과 선택 메모를 studio.json의 노트별 versions에 시간순으로 추가함
- 검토 요청에 저장된 인용과 요청 문구만 사용함. 첫 요청의 웹 검색은 끄고 후속 문답은 기존 Advisor 정책을 따름
- 검토를 시작한 문답에 reviewVersion을 기록함. 다시 볼 문답은 revisit로 표시하고 홈에서 ID로 해당 대화를 엶
- 버전은 초안 Markdown과 공개 데이터에 넣지 않음. 버전을 많이 쌓으면 개인 기록 파일 크기와 저장 비용이 커질 수 있음

## Windows v0.5

- `shared/requirements/advisor-threads.md`에 따라 원고 안에서 대화를 구분함
- `studies`에 현재 대화 `activeThread`와 나머지 대화의 입력 및 인용 `threadDrafts`를 저장함. `chat`의 기존 기록은 `main`으로 보고 순서와 ID를 유지함
- 요청과 스트림은 노트와 대화를 구분하고 현재 대화에서 답을 받은 최근 문답 최대 6쌍만 전송함. 구절에서 새로 질문할 때 출발한 답변 ID는 로컬에만 보관함
- `blog.publicTitle`을 지정하면 미리보기와 발행에 적용함. 비어 있으면 원래 제목을 사용함

- v0.5.1의 `citations`에 인용 구절과 본문 위치 또는 답변 ID를 기록함. `reason`과 주변 문맥은 전송과 발행에서 제외함
- `src/passageTracking.ts`에서 편집할 때마다 메모와 Advisor 인용 위치를 갱신함. 저장과 복원 기준은 `shared/issues/passage-reassigned.md`에 기록함
- `src/QuestionFlow.tsx`에서 위치를 확인한 구절에만 질문 수를 표시함. 연결이 끊긴 구절도 학습 흐름에 남김

## Windows v0.4

- storage.rs에서 공부 문서의 키워드, 맥락과 분류 정보만 추림. 원본 파일명은 해시로 대체함
- 이전 원고의 sources 경로는 유지함. 새 참고 자료와 메모, 탐구 출발점과 복귀, 독자 질문, 성장 기록, 키워드와 장면 설명은 studio.json의 studies 아래 저장함
- advisor.rs에서 Codex app-server를 요청별로 실행함. 표준 입출력으로 임시 대화를 진행하고 Tauri 채널로 답변 조각을 보내며 완성된 답변만 기록함
- 편집 추천은 사용자가 확인한 발췌와 기존 태그만 별도로 전송함. 검색을 끄고 결과를 직접 선택하도록 함
- 원문 조사는 별도 Studio 웹뷰에서 처리함. 앱 명령은 main 창만 허용함
- 프런트엔드 단위 테스트 20건과 Rust 테스트 13건이 통과함. 선택 검사 4건은 실행하지 않음

## v0.3까지의 흐름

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
