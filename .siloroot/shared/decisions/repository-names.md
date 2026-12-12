---
type: decision
status: 확정
created: 2026-12-13
related: [shared/decisions/product-brand.md, shared/decisions/studio-purpose.md]
---

# Q07K.dev의 저장소와 프로젝트 이름 통일

- `shared/decisions/studio-purpose.md`에서 구분한 집필 도구와 공개 블로그의 이름을 논의함

## 맥락

- 두 프로젝트를 Q07K 개인 계정에서 별도로 운영 중

## 정한 것

- 2026-12-13 사용자가 GitHub 저장소, 로컬 폴더, Codex 프로젝트 이름을 함께 변경하도록 요청함

| 역할 | 이전 이름 | 새 이름 |
| --- | --- | --- |
| 집필 도구 | tech-studio | q07k-dev-studio |
| 공개 블로그 | tech-blog | q07k-dev-blog |

## 근거

- 공통 접두어로 두 프로젝트의 관계를 표시하고 끝 단어로 역할을 구분함

## 반영

- GitHub 저장소와 로컬 폴더, Git 원격 주소 변경
- Codex 프로젝트 이름과 두 폴더의 연결 경로 변경
- 화면과 앱 표시명은 `shared/decisions/product-brand.md`에서 별도로 다룸
