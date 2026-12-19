---
type: issue
status: 해결
created: 2026-12-16
related: [shared/requirements/study-dialogue.md]
---

# Advisor 답변에서 분수 수식이 LaTeX 명령으로 보임

- `shared/requirements/study-dialogue.md`의 v0.10.0 원고 피드백 테스트에서 발견함

## 겪은 일

- 응답 완료 후에도 분수에 쓰인 `\frac`와 중괄호가 본문에 그대로 남음
- 표는 행과 열로 표시됐고 원문 링크 버튼도 확인함

## 원인

- `src/Markdown.tsx`의 ReactMarkdown에 remark-gfm만 연결되어 수식 문법을 해석하지 않음

## 해결

- v0.11.0에서 Advisor의 Markdown 응답에 remark-math와 rehype-katex를 적용함
- TeX 인라인과 블록 구분자를 변환하고 KaTeX 글꼴을 앱에 포함함

## 다시 안 나게

- 이전 실계정 답변을 다시 열어 분수와 한글 분모 표시를 확인함
- `tests/feedback.test.mjs`에서 인라인 수식, 블록 수식과 코드 예시 보존을 확인함
