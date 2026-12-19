---
type: decision
status: 확정
created: 2026-12-18
related: [shared/decisions/product-brand.md, shared/conventions/ui-icons.md, shared/design/inquiry-icons.md, shared/design/writing-study-icons.md]
---

# Studio의 범용 아이콘과 맞춤 아이콘에 같은 시각 기준 적용

- `shared/decisions/product-brand.md`의 공통 브랜드를 기능 아이콘으로 확장함

## 맥락

- Blog는 직접 작성한 SVG, Studio는 Lucide React를 사용해 같은 기능에도 도형과 선 굵기가 달랐음

## 정한 것

- 2026-12-18 사용자가 Blog와 Studio의 범용 아이콘을 Lucide로 통일하고 맞춤 아이콘도 디자인과 의미를 일관되게 유지하도록 요청함
- 2026-12-18 사용자가 `shared/design/inquiry-icons.md`에서 답변 복귀 A, 학습 흐름 D, 별도 노트로 탐구 기존 2안을 확정함
- 2026-12-18 사용자가 `shared/design/writing-study-icons.md`에서 원고 피드백 A, 구절 메모 기존 메모지, 학습 키워드 F, 혼자 복습 H를 확정함

## 근거

- 일반 기능은 두 제품에서 같은 도형으로 표시할 수 있음
- 같은 탐구 기록을 편집기와 패널에서 서로 다른 아이콘으로 표시하던 문제를 기능별 정의로 해결할 수 있음

## 반영

- 코드에 공통 아이콘 모듈과 개발용 Playground의 아이콘 화면 적용
- 2026-12-18 Windows v0.12.15로 release/Q07K.dev Studio.exe 교체 후 제품 버전과 빌드의 SHA-256 일치 확인
- 제작과 검수 기준은 `shared/conventions/ui-icons.md`에 기록함
- src/icons.ts에 등록한 세 도형이 확정 시안과 일치함을 확인함
- 모의 대화에서 출발한 답변 복귀와 구절 선택 메뉴의 탐구 분리를 확인함
- 2026-12-18 Windows v0.12.16으로 release/Q07K.dev Studio.exe 교체 후 제품 버전과 빌드의 SHA-256 일치 확인
- A·F·H 도형과 기존 구절 메모를 대조함. 모의 화면에서 첨부와 해제, 참고 자료와 버전 및 대화 기록의 아이콘 유지 확인
- 2026-12-18 Windows v0.12.17로 release/Q07K.dev Studio.exe 교체 후 제품 버전과 빌드의 SHA-256 일치 확인
