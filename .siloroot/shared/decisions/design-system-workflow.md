---
type: decision
status: 확정
created: 2026-12-17
related: [shared/requirements/design-system.md, shared/design/design-system-playground.md, shared/plans/design-system.md]
---

# Studio의 디자인 방향은 실제 화면에서 비교한 뒤 공통 기준으로 남김

- `shared/requirements/design-system.md`의 브랜드 방향을 고르고 코드에 반영하는 방법을 정함

## 맥락

- 인용문을 고를 때 같은 문장을 여러 방식으로 비교해 사용자가 큰 글자와 가로선 조합을 선택함
- 전체 화면에서도 원하는 인상을 먼저 확인하고 색상 코드와 글자 크기를 구체화할 필요가 있음

## 정한 것

- 2026-12-17 사용자가 디자인 방향을 결정하고 Codex가 시안 제작, 구현과 검수를 맡는 방식에 동의함

| 단계 | 사용자 | Codex |
| --- | --- | --- |
| 방향 탐색 | 마음에 드는 인상과 피하고 싶은 느낌을 짚음 | 현재 화면을 분석하고 참고 사례와 후보를 같은 조건에서 보여 줌 |
| 비교와 조정 | 유지할 부분과 바꿀 부분을 고름 | 후보별 차이와 추천 이유를 설명하고 조절 가능한 시안으로 좁혀 감 |
| 공통 기준 확정 | 최종 조합과 적용 범위를 정함 | 선택한 값이 쓰이는 곳과 예외를 기록하고 공통 토큰과 구성 요소로 구현함 |
| 사용성 검수 | 실제로 읽고 쓰면서 불편한 점을 확인함 | 화면별 차이, 입력 동작과 회귀 테스트 결과를 제시함 |

## 근거

- 실제 한국어 본문에서 글자 밀도, 줄바꿈, 주변 패널과 강조색의 관계를 함께 볼 수 있음
- 개발용 Playground에서 기존 구성 요소를 재사용하면 선택한 값이 제품에 어떻게 반영되는지 확인하기 쉬움
- [CodeRabbit 디자이너 사례](https://openai.com/business/customer-stories/coderabbit-design-production-codex/)에서 동작하는 시안에 직접 피드백을 주는 방식을 참고함
- [OpenAI 크리에이티브팀 사례](https://openai.com/index/codex-collaborator-creative-team/)에서 작업에 필요한 조절 도구를 직접 만드는 방식을 참고함

## 반영

- 초반 시안 비교에는 내장 시각화 스킬을 활용하고 반복 검수에는 `shared/design/design-system-playground.md`의 개발용 화면을 사용하기로 함
- Studio 코드로 시작함. Figma 연동과 전용 스킬 제작은 필요성이 드러나면 검토함
- `shared/plans/design-system.md`에 작업 순서와 각 단계의 진행 상태를 기록함
