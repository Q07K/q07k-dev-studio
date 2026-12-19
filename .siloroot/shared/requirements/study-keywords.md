---
type: requirement
status: 진행 중
created: 2026-12-15
related: [shared/roadmap.md, shared/requirements/study-to-draft.md, shared/decisions/learning-workspace.md]
---

# 프로젝트 사례를 빼고 학습 키워드와 맥락만 다시 보기

- `shared/requirements/study-to-draft.md`에서 다룬 첫 집필과 학습 흐름을 개선함

## 문제

- 외부에 공개할 수 없는 프로젝트의 사례가 학습 주제와 섞여 있음

## 목표와 비목표

- 직접 남긴 단어와 공부한 이유를 비공개로 보관함
- SiloRoot의 keywords와 meaning을 우선 사용함. 값이 없으면 태그와 제한된 기술 용어, 관련 쟁점을 추림
- 본문과 원래 파일명을 자료 화면으로 넘기지 않음. 기존 원고 파일과 원본 공부 문서는 그대로 유지함

## 거쳐 온 길

- 2026-12-15 사용자가 정한 우선순위는 `shared/decisions/learning-workspace.md`에 기록함

## 결과

- Windows v0.4에서 원문과 파일명 제외를 단위 테스트로 확인함. 제한된 단어 목록 밖의 표현은 누락될 수 있고 작성한 태그나 의미 자체에 민감한 정보가 있는지는 사람이 확인해야 함
