---
type: plan
status: 완료
created: 2026-12-22
related: [shared/requirements/learning-timeline.md, shared/design/learning-timeline.md]
---

# 가로 학습 타임라인 구현과 확인

- `shared/requirements/learning-timeline.md`의 기록과 배치 조건을 확인함

- [x] `src/studyTimeline.ts`에서 원고와 비공개 기록을 노트와 날짜별로 묶음
- [x] `src/LearningTimeline.tsx`와 `src/timeline.css`로 기존 홈 아래에 시간축과 상세 보기를 추가함
- [x] `tests/studyTimeline.test.mjs`에서 기존 데이터, 주간 경계, 공백, 파생·복귀, 같은 날 여러 기록과 판단 변화 확인
- [x] 브라우저에서 760·1024·1240·1440px 너비로 기록 전환과 빈 주 이동을 확인함
- [x] 같은 폭에서 페이지 높이와 스크롤 위치, 차트·상세 영역의 세로 위치 변화 0px 확인
- [x] 모의 원고 입력 후 재시작, 다섯 행 스크롤, 긴 내용 열기와 닫기, 나의 성장 필터 확인
- [x] Windows 앱의 최대화 창과 일반 창에서 실제 기록을 전환하고 일반 창에서 차트와 팝업의 내부 스크롤, 상세 카드와 버튼 위치를 화면으로 비교함
- [x] `shared/issues/timeline-back-navigation.md` 해결 후 이전 주와 선택 기록 복원 확인. 1240×690에서 홈 168px, 차트 92px 스크롤 위치가 복귀 전후 동일함
- [x] 1240×860에서 실제 기록으로 페이지 스크롤 없이 상세 카드까지 표시함. Windows 앱에서 마크다운 제목과 인용문, 복귀 시 선택과 차트 위치를 확인함
- [x] 브라우저 모의 기록으로 제목·강조·목록·표·코드와 질문 전체 보기를 확인함. 760·1024·1240·1440px 너비에서 기록 전환 중 차트와 상세 영역의 위치 변화 0px 확인
