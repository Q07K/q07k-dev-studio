---
type: issue
status: 열림
created: 2026-12-30
related: [shared/plans/desktop-advisor-qa.md]
---

# 병렬 검사 중 마크다운 목록과 제목의 일부 결과가 빠짐

`shared/plans/desktop-advisor-qa.md`의 v0.26.0 재검사에서 전체 단위 검사를 함께 실행하다 발견함.

## 겪은 일

- 첫 실행에서 `tests/liveMarkdown.test.mjs`의 하위 목록 표시가 빠져 207개 중 206개 통과함
- 같은 들여쓰기 검사를 단독으로 실행하면 통과함
- 두 번째 전체 실행에서는 제목 간격과 목록·인용문 간격 검사에서 뒤쪽 행이 빠져 207개 중 205개 통과함
- `node --experimental-strip-types --test --test-concurrency=1 tests/*.test.mjs`로 순차 실행하면 207개 통과함
- 다른 검사를 모두 마친 후 코드 변경 없이 기본 명령 `npm test`를 단독으로 다시 실행해 207개 통과함

## 확인할 점

- `src/liveMarkdown.ts`와 `src/listEditing.ts`가 편집기 상태의 구문 트리를 참조함
- 설치된 CodeMirror 언어 모듈은 상태를 만들거나 변경할 때 20ms 안에 분석을 끝내지 못하면 일부만 반영할 수 있음
- 실패한 시점의 트리 완성 여부를 측정하지 않아 원인은 아직 확정하지 않음
- Advisor의 실제 입력 검사에서 관찰한 증상과 구분함
