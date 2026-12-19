---
type: idea
status: 완료
created: 2026-12-19
related: [shared/ideas/study-dialogue.md, shared/issues/advisor-first-reply.md, shared/requirements/advisor-progress.md]
---

# Advisor에서 답변을 기다리는 동안 검색 활동과 추론 요약 보기

- `shared/ideas/study-dialogue.md`의 원고 옆 대화에서 사용자가 ‘답변 생성 중’과 ‘자료 검색 중’이 번갈아 나오는 이유와 사고 중 텍스트를 볼 수 있는지 물음
- 추론 강도를 유지하면서 화면에 실시간 내역을 표시하는 범위는 `shared/requirements/advisor-progress.md`에서 관리함

## 화면 제안

- 첫 본문이 오기 전에는 ‘답변 대기 중’과 전송 후 경과 시간을 한 줄에 유지함
- 검색이 시작되면 아래에 ‘웹 검색 중’을 표시하고 모든 검색이 끝나면 ‘웹 검색 완료’로 남김
- 검색이 이어져도 완료한 작업 수를 유지함. 검색 작업 수와 출처 수를 구분함
- 모델이 보낸 진행 안내나 추론 요약은 종류를 구분해 펼쳐 볼 수 있게 함
- 본문이 오면 활동 내역을 접고 답변을 보여 줌. 진행 문구는 원고 피드백과 다음 질문의 대화 기록에서 제외함

## 확인할 점

- Studio v0.12.17은 추론과 웹 검색의 시작·종료만 구분함. 요약을 따로 요청하지 않으며 로컬 모델 정보에서 기본 요약 설정은 `none`임
- [Codex 앱 서버 문서](https://developers.openai.com/codex/app-server/)와 CLI 0.170.0의 이벤트 규격에 `item/reasoning/summaryTextDelta`가 있음
- [OpenAI 추론 요약 안내](https://developers.openai.com/api/docs/guides/reasoning/#reasoning-summaries)에 따라 지원 모델에서 요약을 요청할 수 있음
- 2026-12-19 가상 예문 3건 중 2건에서 첫 본문 전에 요약을 받음. 실측값은 `shared/issues/advisor-first-reply.md`에 기록함
- 요약이 없으면 해당 영역을 생략하고 한국어 요약이 항상 온다고 가정하지 않음
