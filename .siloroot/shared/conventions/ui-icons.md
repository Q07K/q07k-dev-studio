---
type: convention
status: 사용 중
created: 2026-12-18
related: [shared/decisions/ui-icons.md]
---

# Studio 아이콘 제작과 검수

- `shared/decisions/ui-icons.md`에 따른 Blog와 Studio 공통 기준
- 범용 동작은 Lucide에서 선택함. 검색은 Search, 닫기는 X, 뒤로 가기는 ArrowLeft로 맞춤
- 같은 동작은 화면이 달라도 같은 도형과 용어로 표시함
- 기존 아이콘으로 기능을 구별하기 어려울 때만 새 도형을 만듦
- 맞춤 아이콘은 같은 대상을 나타내는 기본 도형을 재사용하고 동작을 구별하는 표시만 더함
- 24×24 좌표계, 기본 선 굵기 1.75, 둥근 선 끝과 이음, currentColor, 채움 없는 윤곽선을 사용함
- 색과 굵기는 공통 스타일에서 상속함. 선택 상태를 나타내는 채움은 같은 기능에 일관되게 사용함
- 16px와 20px에서 비슷한 Lucide 아이콘과 나란히 놓고 여백, 중심, 선의 무게와 식별성을 확인함
- 밝은 화면과 어두운 화면에서 기본, 선택, 비활성 상태를 비교함
- 아이콘 전용 버튼에는 동작을 설명하는 접근성 이름을 붙임
- 로고, 창 제어와 수치를 나타내는 그래픽은 각각의 표현 규칙을 유지함

## Studio 적용

- src/icons.ts에서 내보내고 화면에서는 해당 모듈을 사용함
- 새 맞춤 도형은 createLucideIcon으로 등록해 Lucide의 선과 테마 설정을 상속함
- 출발한 답변으로 돌아가기는 ReturnToAnswerIcon, 학습 흐름은 LearningFlowIcon을 사용함
- 별도 노트로 탐구와 구절 메뉴의 탐구 분리는 ExploreNoteIcon을 함께 사용함
- 구절 메모는 StickyNote, 탐구 기록은 BookOpenText를 사용함
- Advisor 원고 피드백은 DraftFeedbackIcon을 쓰고 첨부 후에는 Check로 표시함. 원문 보기의 FileText는 유지함
- 사이드바의 학습 키워드는 StudyKeywordIcon, 혼자 복습은 SelfReviewIcon을 사용함
- 새 기능별 아이콘은 Playground의 아이콘 화면에 동작 이름을 함께 표시함
- 일반 도구는 16px, 큰 동작은 20px로 확인함. 수식과 사용량 링에 공통 아이콘 스타일을 적용하지 않음
