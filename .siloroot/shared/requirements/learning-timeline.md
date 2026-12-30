---
type: requirement
status: 완료
created: 2026-12-22
related: [shared/ideas/learning-timeline.md, shared/roadmap.md, shared/design/learning-timeline.md, shared/plans/learning-timeline.md, shared/requirements/topic-workspace.md, shared/requirements/study-progress.md, shared/issues/timeline-back-navigation.md]
---

# 홈의 가로 학습 타임라인에서 탐구 재개하기

- `shared/ideas/learning-timeline.md`에서 채택한 가로형 시안을 실제 학습 기록과 연결함

## 문제

- 최근 노트 목록에서는 파생 질문이 생긴 시점과 본론으로 돌아온 경로를 한눈에 보기 어려움
- 선택한 질문과 설명의 길이, 버튼 수에 따라 화면이 위아래로 밀리면 연속으로 기록을 읽기 어려움

## 목표와 비목표

- 최근 7일의 노트별 활동 날짜와 파생·복귀·판단 변화를 표시함
- 기록을 선택해 당시 설명을 읽고 관련 노트와 대화에 복귀함
- 수집하지 않은 과거 작업 시간과 학습 성과를 추정하지 않음
- 기록이나 주를 바꿀 때 페이지와 차트 배치를 유지함. 상세는 선택한 구간 옆에서 열고 같은 구간 안에서는 기록 이동 버튼 위치를 유지함

## 거쳐 온 길

| 종류 | 문서 |
| --- | --- |
| 아이디어 | `shared/ideas/learning-timeline.md` |
| 설계 | `shared/design/learning-timeline.md` |
| 구현과 확인 | `shared/plans/learning-timeline.md` |

## 결과

- v0.16.0 Windows 빌드와 브라우저 모의 검수 완료. 사용 중인 데이터는 읽기 전용으로 집계 확인함
- 사용자가 이전 앱을 종료한 뒤 고정 실행 경로의 제품 버전 0.16.0과 빌드 결과의 바이트 일치를 확인함
- Windows 앱에서 실제 기록을 선택하고 팝업을 열고 닫을 때 화면 배치가 유지됨을 확인함
- v0.16.1에서 `shared/issues/timeline-back-navigation.md`의 복귀 문제를 해결함. 기본 창에서 최근 노트와 다시 볼 질문을 줄이고 타임라인 상세 카드까지 한 화면에 표시함
- 미리보기와 전체 내용에 마크다운 서식을 적용함. 실행 파일의 제품 버전과 빌드 결과 일치를 확인함
- 2026-12-23 브라우저 미리보기에서 하단 카드를 팝오버로 변경함. 막대와 판단 변화, 기록 이동, 전체 내용, 닫기와 노트 복귀를 확인함. Windows v0.16.2에 반영함
