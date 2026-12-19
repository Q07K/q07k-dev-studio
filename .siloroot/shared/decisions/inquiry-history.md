---
type: decision
status: 확정
created: 2026-12-14
related: [shared/decisions/note-versions.md, shared/design/studio-responsibilities.md, shared/ideas/topic-reading-paths.md, shared/decisions/note-authorship.md, shared/requirements/topic-workspace.md]
---

# 원고를 재구성해도 Studio에 실제 탐구 순서를 보존한다

- `shared/design/studio-responsibilities.md`의 학습 재개와 기술 선택 글의 구성 기준을 논의하며 정함

## 맥락

- 작성자가 의문을 풀어 간 순서와 독자가 설명을 이해하기 좋은 순서가 다를 수 있음
- 최종 원고만 남으면 어떤 의문에서 출발해 다른 주제를 파고들었는지 되짚기 어려움

## 정한 것

- 2026-12-14 작성자가 실제 탐구 순서를 Studio에 온전히 남기고 공개할 설명 순서는 따로 정하기로 함

| 구분 | 남길 내용 |
| --- | --- |
| Studio의 학습 기록 | 처음 생각과 그 이유, 질문이 갈라진 계기, 각 갈래에서 확인한 내용, 본론으로 돌아온 시점과 판단의 변화를 실제 순서대로 보존 |
| 공개 본문 | 처음에 왜 그렇게 생각했는지, 무엇을 계기로 판단이 어떻게 달라졌는지 독자가 이해할 수 있게 설명 |
| 심화 내용 | 선택의 이유를 이해하는 데 필요한 대목은 본문에 남기고 세부 원리는 필요에 따라 별도 글로 연결 |

- 노트가 블로그 초안으로 이어지는 원칙은 `shared/decisions/note-authorship.md`를 따름
- 나중에 공개한 심화 글의 연결 방식은 `shared/ideas/topic-reading-paths.md`에서 검토함

## 확인할 사례

- 청크 크기를 비교하다가 내적을 공부한 뒤 원래 질문으로 돌아왔다고 가정함
- 원고에서 내적 설명을 분리하고 실험 순서를 바꿔도 Studio에서 내적을 찾아본 이유와 돌아온 지점을 따라갈 수 있어야 함
- 독자는 내적에 관한 별도 글을 읽지 않아도 작성자가 처음 가정과 선택 기준을 바꾼 이유를 이해할 수 있어야 함

## 반영

- Studio 역할 설계와 글 구성 원칙에 반영함
- Windows v0.2에서 직접 남긴 질문과 파생 질문을 원고와 별도로 기록하고 작성 순서대로 표시함
- 당시 선택한 구절과 연결 이유, 현재 답변을 다시 볼 수 있음. 질문별 답변의 이전 버전과 모든 이동 이력은 수집하지 않음
- v0.4에서 별도 노트로 나눈 질문과 이유, 직접 남긴 판단과 복귀 시점을 기록함. `shared/requirements/topic-workspace.md`
- v0.6에서 검토 대화의 출발점과 직접 고친 본문을 버전별로 보존함. `shared/decisions/note-versions.md`
