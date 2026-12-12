# Q07K.dev Studio

공부한 내용을 기억에서 꺼내 내 말로 설명하고, 근거를 찾아 기술 글로 이어 쓰는 Windows 데스크톱 앱입니다. Rust와 Tauri 2로 파일을 관리하고 React와 TypeScript로 화면을 구성합니다.

## 첫 기록 남기기

1. Windows x64에서 `Q07K.dev Studio.exe`를 열거나 설치 파일을 실행합니다. WebView2 런타임이 필요합니다.
2. 기본 공부 폴더는 `%USERPROFILE%\siloroot-home\study`입니다. 다른 위치에 있다면 사이드바 아래 **SiloRoot → 폴더 선택**에서 공부 폴더를 지정하세요. YAML 머리말에 `type: study`가 있는 UTF-8 Markdown 파일을 읽습니다.
3. 홈에서 **오늘의 질문**에 기억나는 답이나 막힌 지점을 한 줄 적고 Enter로 기록합니다. **내 질문 적기**로 직접 시작해도 됩니다. 질문은 앱에 포함된 예시와 노트의 질문, 제목에서 가져옵니다.
4. 시간이 부족하면 **오늘은 여기까지**를 누르세요. **공부 기록**에서 이전 답을 다시 볼 수 있습니다.
5. **원고로 이어 쓰기**를 누르면 질문과 답이 원고에 들어갑니다. **참고 노트**에서 여러 원문을 대조하거나 **나란히**에서 Markdown 편집과 미리보기를 함께 사용할 수 있습니다.

| 키 | 동작 |
| --- | --- |
| Ctrl + K | 작업실 사이드바를 펼치고 노트, 공부 기록과 원고 검색 |
| Enter / Shift + Enter | 홈에서 기록 / 줄바꿈 |
| Ctrl + S | 지금 저장 |
| Ctrl + B | 편집기 밖에서 사이드바 접기 또는 펼치기 |
| Esc | 설정에서 이전 작업 화면으로 돌아가기 |

## 설정 및 프로필

작업실 아래에서 **설정 및 프로필**을 누르면 사이드바가 설정 메뉴로 바뀝니다. **개인 설정**에서 로컬 프로필과 키보드 단축키를 확인하고, **데이터 관리**에서 SiloRoot 공부 폴더와 원고 저장 공간을 관리할 수 있습니다.

**작업실로 돌아가기**를 누르거나 Esc를 누르면 보던 화면으로 돌아갑니다. 편집 중이던 원고의 보기 방식과 실행 취소 기록도 유지됩니다.

## 저장과 복구

공부 노트는 읽기 전용입니다. 인터넷 연결 없이도 원고를 쓰고 저장할 수 있습니다. 입력을 멈추면 자동 저장하며 편집 중 창을 닫으면 다음 실행 때 해당 원고를 엽니다. 아무것도 입력하지 않은 새 편집창은 저장하지 않습니다.

**설정 및 프로필 → 저장 공간 → 저장 폴더 열기**에서 `%LOCALAPPDATA%\dev.q07k.techstudio\workspace`를 확인할 수 있습니다.

- `<UUID>.md`에 원고 본문, 제목, 수정 시각, 참고 노트 경로를 저장합니다. 경로에는 개인 정보가 포함될 수 있으므로 외부 공유 전에 머리말을 확인하세요.
- `studio.json`에는 질문과 답, 입력 중인 내용, 활동 날짜가 들어갑니다. 직접 선택한 공부 폴더는 `library.json`에 기록합니다.
- `previous`는 각 파일의 직전 사본만 보관합니다. 외부 변경으로 저장이 막히면 복구 사본을 선택해 `recovery`에 현재 내용을 따로 보관할 수 있습니다.

v0.1은 Windows에서 로컬 초안까지 지원합니다. AI 대화, 블로그 발행, 기기 간 동기화, 일정 알림과 주제별 성장 차트는 포함하지 않습니다.

## 개발과 검증

Windows용 Node.js 22.20, Rust MSVC 툴체인, Visual Studio C++ 빌드 도구와 WebView2 환경에서 확인했습니다.

```powershell
npm ci
npm run desktop
```

```powershell
npm test
npm run build
cargo test --release --manifest-path src-tauri/Cargo.toml
```

- `npm run package`로 단독 실행 파일을 `src-tauri/target/release/tech-studio.exe`에 만듭니다.
- `npm run tauri -- build --bundles nsis`로 설치 파일을 `src-tauri/target/release/bundle/nsis/`에 만듭니다. 최초 빌드 시 패키지와 설치 도구를 받기 위해 인터넷 연결이 필요합니다.
