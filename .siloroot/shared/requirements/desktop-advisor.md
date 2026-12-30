---
type: requirement
status: 완료
created: 2026-12-30
related: [shared/ideas/desktop-advisor.md, shared/requirements/advisor-threads.md, shared/decisions/studio-window.md, shared/issues/advisor-workspace-startup.md, shared/issues/advisor-pending-reply.md, shared/issues/advisor-bezel-rectangle.md, shared/plans/desktop-advisor-qa.md, shared/design/advisor-liquid-bezel.md, shared/issues/advisor-widget-stream.md, shared/design/advisor-window-movement.md]
---

# Studio 창을 닫아도 화면 가장자리에서 Advisor 사용하기

## 문제

다른 앱에서 공부할 때마다 질문이나 메모를 남기려고 Studio 창으로 전환해야 했음.

## 목표와 비목표

- Windows에서 Studio를 시작하면 기본 모니터 작업 영역에 Advisor 손잡이가 나타남. 본창을 닫아도 저장을 마치고 계속 사용할 수 있음.
- 메뉴를 당겨 분리하고 모니터 베젤에 다시 붙일 수 있음. 작업표시줄이 있는 변에는 붙지 않음. 다음 실행 때도 유효한 위치를 유지함.
- 빠르게 끌다 놓으면 그 방향과 속도에 따라 이동하고 이동 중이나 충돌 직후에도 다시 잡을 수 있음. 멈추고 놓으면 그 자리에 원으로 남음.
- 캡처는 사용자가 선택한 영역만 미리 보여 주고 보내기를 눌렀을 때만 질문에 첨부함.
- 트레이에서 창을 다시 열거나 완전히 종료할 수 있음. Windows 로그인 시 자동 시작은 설정하지 않음.

## 거쳐 온 길

| 종류 | 문서 |
| --- | --- |
| 아이디어 | `shared/ideas/desktop-advisor.md` |
| 대화 저장 | `shared/requirements/advisor-threads.md` |
| 창 배치 | `shared/decisions/studio-window.md` |
| 양방향 대화 검증 | `shared/plans/desktop-advisor-qa.md` |

## 결과

- v0.26.2에서 채팅, 메모, 검색 창의 제목 영역을 끌면 위젯은 제자리에 두고 창만 옮김. 창을 다시 열면 마지막 위치로 복원함. `shared/design/advisor-window-movement.md`의 A안을 적용함.
- 위젯에서 보낸 질문의 답변이 창을 닫은 뒤 완료되면 C안의 ‘새 답변’ 알림을 표시함. 양옆 손잡이는 세로쓰기, 위아래 손잡이와 분리한 원은 가로쓰기를 사용함.
- 알림은 위젯에서 해당 대화를 열면 사라지며 앱을 종료하면 초기화됨. 모의 검사 범위는 `shared/plans/desktop-advisor-qa.md`에 기록함.

- v0.26.1부터 위젯에서 질문을 보내면 말풍선과 답변이 차례로 나타남. 창 밖을 누르면 채팅창이 닫히고 손잡이로 다시 열면 작성 중인 다음 질문과 대화가 이어짐. `shared/issues/advisor-widget-stream.md`에 기록함.

- v0.25.0부터 원을 던지면 관성으로 이동하고 베젤에 닿은 각도와 속도에 따라 물결이 생김. 작업표시줄 쪽으로 던지면 튕겨 나옴. 접힌 손잡이와 정지한 원의 크기는 유지함. 움직임과 부착 규칙은 `shared/design/advisor-liquid-bezel.md`, 실제 입력 검증은 `shared/plans/desktop-advisor-qa.md`에 기록함.

- 접힌 손잡이는 56×6px이고 마우스를 올리면 44px 원형 버튼 다섯 개가 펼쳐짐. 분리한 원은 54px이며 버튼 이름은 가리키거나 키보드로 초점을 옮기면 표시함.
- v0.24.7부터 베젤에 붙은 손잡이는 가로와 세로를 각각 16배로 그린 뒤 물리 픽셀마다 256개 표본을 합침. 메뉴를 펼쳐도 같은 곡선을 유지하고 당기는 동안에는 기존 SVG 애니메이션을 사용함. 검증 결과는 `shared/plans/desktop-advisor-qa.md`에 기록함.
- v0.24.8에서는 당기는 목과 분리된 원, 다시 붙고 반동이 멎는 과정에도 같은 16×16 표본을 적용함. 각 행의 양 끝에서 곡선과 만나는 지점을 구해 중간을 채움. 분리 직전에는 원의 중심이 포인터를 따라가며 기존 손잡이 크기, 분리 거리와 반동 시간은 유지함.
- v0.24.3부터 작업 영역의 경계가 실제 모니터 끝과 다르거나 Windows가 작업표시줄 위치로 알린 변은 부착 대상에서 제외함. 이쪽에 놓으면 원으로 남음. 저장된 위치나 초기화 위치가 가려지면 반대편 베젤의 같은 비율 지점으로 옮김.
- 새 질문과 동료 대화는 원고별 대화로 남김. 빠른 메모는 내 원고에 저장함. 기존 원고, 원고별 대화, 연결한 학습 노트를 검색할 수 있음.
- 본창의 저장 대기열만 파일을 쓰며 별도 창은 본창을 통해 조회와 전송을 요청함.
- v0.24.0 실행 파일을 교체하고 실행함. 프런트엔드 테스트 160개와 Rust 테스트 43개가 통과함. 별도의 환경이나 외부 연동을 사용하는 Rust 테스트 7개는 제외함.
- 닫기 동작은 저장 성공과 실패, 전송 중 보호, 완전 종료, 다른 운영체제의 종료 분기를 모의 입력으로 확인함.
- Windows v0.24.0에서 본창의 닫기 버튼을 누른 뒤 오른쪽 손잡이로 새 질문을 열어 17과 25의 합을 물었음. Advisor에 `17 + 25 = 42`가 표시됐고 본창은 계속 닫혀 있었음. 질문과 답변이 모두 `studio.json`에 저장됨.
- v0.24.1에서 저장소를 먼저 등록하도록 고친 뒤 다시 시도 없이 작업 공간과 Advisor가 열리는 것을 확인함. `shared/issues/advisor-workspace-startup.md`에 기록함.
- v0.24.1에서 본창을 닫고 Advisor의 대화 이어가기로 v0.24.0에서 나눈 대화를 열었음. 이전 값을 쓰지 않고 방금 구한 값에 8을 더해 달라고 하자 `42 + 8 = 50`이 표시됨. 두 문답이 같은 대화에 저장됐고 답변이 올 때까지 본창은 닫혀 있었음.
- Advisor에서 ‘Studio 열기’를 누르자 해당 원고와 오른쪽 AI 대화가 바로 열렸음. 두 질문과 답변이 같은 순서로 표시됐고 본창의 저장 상태는 ‘저장됨’이었음.
- 반대로 Studio에서 방금 구한 값을 2로 나누고 3을 빼 달라고 하자 `50 ÷ 2 − 3 = 22`가 표시됨. ‘저장됨’을 확인하고 본창을 닫은 뒤 Advisor의 ‘대화 이어가기’에서 같은 대화를 열었음. 두 화면의 질문 세 개와 답변 세 개가 문구와 순서까지 일치했고 저장 파일에도 같은 대화에 세 문답이 한 번씩 남았음.
- v0.24.1에서 답변을 받기 전에 본창을 닫아도 생성과 저장은 끝났음. 열린 Advisor에는 자동으로 표시되지 않아 목록에서 대화를 다시 열어 확인함.
- v0.24.2에서 본창을 닫은 뒤 열린 Advisor에 새 질문과 대기 표시, 최종 답변이 자동으로 나타남. 재시작 후 다섯 문답의 복원도 확인함. `shared/issues/advisor-pending-reply.md`에 기록함.
- 상단 손잡이 아래의 흰 사각형과 빠르게 끌 때의 문제를 수정함. `shared/issues/advisor-bezel-rectangle.md`와 `shared/plans/desktop-advisor-qa.md`에 재현 과정과 검증 범위를 기록함.
- Windows v0.24.2에서 Studio 프로세스를 강제 종료하고 같은 실행 파일의 인스턴스가 0개인지 확인한 뒤 재실행함. 종료 전후 모두 작업표시줄 윗선 중앙에 검은 손잡이가 접힌 상태로 표시됐고 흰 사각형은 없었음. 트레이의 ‘완전히 종료’ 경로는 이번 검사에 포함하지 않음.
- 별도로 Windows v0.24.2에서 사용자가 트레이의 ‘완전히 종료’를 선택함. Studio 프로세스와 두 창이 모두 사라진 뒤 같은 실행 파일을 다시 열었음. 새 프로세스 하나가 응답했고 손잡이는 조작 없이 작업표시줄 윗선 중앙에 접힌 상태로 복원됨. 종료 전후 화면에서 흰 사각형은 보이지 않았음.
