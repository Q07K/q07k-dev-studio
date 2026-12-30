---
type: issue
status: 해결
created: 2026-12-19
related: [shared/requirements/study-dialogue.md]
---

# 원고 피드백에서 Advisor가 그림 경로만 읽음

- `shared/requirements/study-dialogue.md`의 원고 피드백을 사용하다 발견함

## 겪은 일

- 편집기에 보이는 RAG 흐름 그림을 물었을 때 Advisor가 그림 파일을 다시 첨부해 달라고 답함

## 원인

- 편집기는 본문 경로로 저장된 PNG를 열었지만 Advisor 요청에는 Markdown 텍스트만 넣음

## 해결

- v0.12.25에서 본문에 처음 나온 순서대로 Studio 그림을 한 번씩 첨부함
- 코드 예시, 외부 주소와 본문에 없는 썸네일은 제외함
- 원고별 저장 폴더에서 파일 이름과 내용의 해시를 대조함. 그림이 없거나 변경됐으면 전송을 중단하고 해당 그림 번호를 표시함

## 다시 안 나게

- 자동 테스트에서 그림 순서, 중복, 원고 구분, 변조, 요청 형식과 세션 종료 후 임시 파일 정리를 확인함
- 모의 화면에서 첨부 수와 후속 질문의 전송 범위를 확인함
- 설치된 Codex CLI와 로컬 모의 서버로 예제 PNG가 `input_image`에 담기는 것을 확인함. 실계정 모델 응답은 미확인
