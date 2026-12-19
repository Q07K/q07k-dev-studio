---
type: design
status: 확정
created: 2026-12-18
related: [shared/decisions/ui-icons.md, shared/design/advisor-note-action.md, shared/conventions/ui-icons.md, shared/design/writing-study-icons.md]
---

# Studio 대화와 탐구 아이콘 시안

- `shared/decisions/ui-icons.md`의 공통 기준에 맞춰 v0.12.15의 탐구 동작을 비교함
- 확정한 세 동작 외에 추가로 검토한 아이콘은 `shared/design/writing-study-icons.md`에 기록함
- v0.12.15의 Advisor 대화 기록에서 출발한 답변으로 돌아가기와 학습 흐름에 같은 GitBranch를 사용했음
- 구절 선택 메뉴의 탐구 분리와 Advisor의 별도 노트로 탐구는 같은 패널을 열어 한 도형을 제안함
- `shared/design/advisor-note-action.md`에서 선택한 NotebookPen을 비교 기준으로 유지함

| 동작 | 화살표와 경로 | 답변과 가지 |
| --- | --- | --- |
| 출발한 답변으로 돌아가기 | 말풍선 안쪽의 복귀 화살표 | 말풍선 바깥으로 나오는 화살표 |
| 학습 흐름 | 두 지점을 연결하는 경로 | 하나에서 둘로 갈라지는 도식 |
| 별도 노트로 탐구 | 오른쪽 위를 향하는 노트 화살표 | 노트에서 갈라지는 가지 |

## 비교 기준

- 24×24 좌표계, 선 굵기 1.75, 둥근 선 끝과 이음, 채움 없음
- 16px와 20px에서 기존 아이콘과 비교함. 밝은 화면과 어두운 화면에서 현재와 시안 전환을 확인함
- 비교 시점의 앱 코드와 실행 파일은 v0.12.15 기준

## 두 번째 비교 · 2026-12-18

- 사용자가 별도 노트로 탐구에 기존 2안의 노트와 가지(qi-fork)를 선택함
- 구절 선택 메뉴의 탐구 분리에도 같은 도형을 쓰는 방안을 미리보기에 반영함
- 2026-12-18 사용자가 출발한 답변으로 돌아가기 A(qi-answer), 학습 흐름 D(qi-trail), 별도 노트로 탐구 기존 2안(qi-fork)을 확정함
- 기존 1안과 D는 화살표만 다름. 밝은 화면과 어두운 화면, 16px와 20px에서 조합을 확인함

| 동작 | 후보 | 구분 |
| --- | --- | --- |
| 출발한 답변으로 돌아가기 | A · 답변 복귀 | 말풍선 아래에서 왼쪽으로 돌아가는 화살표 |
| 출발한 답변으로 돌아가기 | B · 이전 대화 | 말풍선 왼쪽에 꺾쇠 |
| 출발한 답변으로 돌아가기 | C · 출발점 | 한 점에서 출발해 왼쪽 위로 돌아가는 경로 |
| 학습 흐름 | D · 화살표 제거 | 기존 1안의 두 점과 경로 유지 |
| 학습 흐름 | E · 중간 지점 | 경로 가운데 탐구 단계 추가 |
| 학습 흐름 | F · 두 점 연결 | 짧은 곡선으로 두 지점 연결 |

### 두 번째 비교 도형 · A부터 F까지

```svg
<g id="qi-answer"><path d="M4 3h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7l-4.2 3a.5.5 0 0 1-.8-.4V5a2 2 0 0 1 2-2ZM6 8h6"/><path d="M21 9v6a3 3 0 0 1-3 3H9m3-3-3 3 3 3"/></g>
<g id="qi-previous"><path d="M6 8 2 12l4 4"/><path d="M11 4h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6.5L9 21V6a2 2 0 0 1 2-2Z M13 9h5m-5 4h3"/></g>
<g id="qi-point"><circle cx="18.5" cy="18.5" r="2.75"/><path d="M18.5 15.75V11a4 4 0 0 0-4-4H3m4-4L3 7l4 4"/></g>
<g id="qi-trail"><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7.5 5h9a3.5 3.5 0 0 1 0 7h-9a3.5 3.5 0 0 0 0 7h9"/></g>
<g id="qi-stop"><circle cx="5" cy="5" r="2.5"/><circle cx="12" cy="12" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7.5 5h9a3.5 3.5 0 0 1 0 7h-2M9.5 12h-2a3.5 3.5 0 0 0 0 7h9"/></g>
<g id="qi-step"><circle cx="5" cy="18.5" r="2.5"/><circle cx="19" cy="5.5" r="2.5"/><path d="M7.5 18.5H9a3 3 0 0 0 3-3v-7a3 3 0 0 1 3-3h1.5"/></g>
```

## 첫 번째 비교 도형

- 위 표의 동작 순서대로 화살표와 경로 3개, 답변과 가지 3개

```svg
<g id="qi-reply"><path d="M5 3h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8l-4.2 3.1a.5.5 0 0 1-.8-.4V5a2 2 0 0 1 2-2Z"/><path d="m11 7-3.5 3 3.5 3M7.5 10H14a3 3 0 0 1 3 3v.5"/></g>
<g id="qi-route"><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7.5 5h9a3.5 3.5 0 0 1 0 7h-9a3.5 3.5 0 0 0 0 7h9M13.5 9 10.5 12l3 3"/></g>
<g id="qi-open"><path d="M11 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6M2 7h4M2 12h4M2 17h4"/><path d="M11 13 21 3m-6 0h6v6"/></g>
<g id="qi-origin"><path d="M4 12V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2v4l-4.5-4H12M8 8h8"/><path d="m6 13-4 4 4 4M2 17h6a4 4 0 0 0 4-4v-1"/></g>
<g id="qi-map"><rect x="7" y="2.5" width="10" height="6" rx="2"/><path d="M12 8.5V13m-7 3v-1a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1"/><circle cx="5" cy="19" r="2.75"/><circle cx="19" cy="19" r="2.75"/></g>
<g id="qi-fork"><path d="M11 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5M2 7h4M2 12h4M2 17h4"/><path d="M11 16V7m0 9c0-7 8-2 8-8.5"/><circle cx="19" cy="5" r="2.5"/></g>
```
