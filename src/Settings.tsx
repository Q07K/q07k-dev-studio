import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { GuideButton } from "./Guide";
import {
  ArrowLeft,
  CircleUserRound,
  FolderOpen,
  HardDrive,
  Keyboard,
  RefreshCw,
  Server,
  Github,
  SquareTerminal,
} from "./icons";
import type { Library } from "./model";
import { Button, Head, Hint, StudioBrand } from "./ui";
import { ConnectionPanel } from "./Connections";

const pages = {
  profile: { title: "내 프로필", icon: CircleUserRound },
  shortcuts: { title: "키보드 단축키", icon: Keyboard },
  library: { title: "SiloRoot 연결", icon: Server },
  storage: { title: "저장 공간", icon: HardDrive },
  codex: { title: "Codex CLI", icon: SquareTerminal },
  gh: { title: "GitHub CLI", icon: Github },
};
export type SettingsPage = keyof typeof pages;

function StudioVersion() {
  const [version, setVersion] = useState("확인 중…");
  useEffect(() => {
    void getVersion().then(
      (value) => setVersion("v" + value),
      () => setVersion("확인 불가"),
    );
  }, []);
  return (
    <footer className="railFoot">
      <hr />
      <small className="flex justify-between px-2.5 py-1.5">
        Studio 버전 <span>{version}</span>
      </small>
    </footer>
  );
}

export function SettingsSidebar({
  page,
  select,
  onExit,
}: {
  page: SettingsPage;
  select: (page: SettingsPage) => void;
  onExit: () => void;
}) {
  function item(id: SettingsPage) {
    const { title, icon: Icon } = pages[id];
    return (
      <button
        className={page === id ? "selected" : ""}
        aria-current={page === id ? "page" : undefined}
        onClick={() => select(id)}
      >
        <Icon />
        {title}
      </button>
    );
  }
  return (
    <aside className="rail">
      <button
        className="brand-home"
        aria-label="Q07K.dev Studio 작업실"
        onClick={onExit}
      >
        <StudioBrand />
      </button>
      <nav aria-label="설정 및 프로필">
        <button
          autoFocus
          className="settingsBack"
          onClick={onExit}
          aria-keyshortcuts="Escape"
        >
          <ArrowLeft />
          작업실로 돌아가기
          <kbd aria-hidden="true">Esc</kbd>
        </button>
        <h4>개인 설정</h4>
        {item("profile")}
        {item("shortcuts")}
        <GuideButton chapter="intro" settings />
        <h4>데이터 관리</h4>
        {item("library")}
        {item("storage")}
        <h4>블로그 연동</h4>
        {item("codex")}
        {item("gh")}
      </nav>
      <StudioVersion />
    </aside>
  );
}

const shortcuts = [
  ["현재 화면의 사용 가이드", "F1"],
  ["노트와 원고 검색", "Ctrl + K"],
  ["지금 저장", "Ctrl + S"],
  ["작업실 사이드바 전환 (편집기 밖)", "Ctrl + B"],
  ["AI 질문 전송 / 혼자 복습 기록", "Enter"],
  ["AI 대화와 복습에서 줄바꿈", "Shift + Enter"],
  ["설정에서 작업실로 돌아가기", "Esc"],
];

export function SettingsPanel({
  page,
  library,
  path,
  busy,
  reload,
  openFolder,
}: {
  page: SettingsPage;
  library: Library;
  path: string;
  busy: boolean;
  reload: (pick: boolean) => void;
  openFolder: () => void;
}) {
  return (
    <main key={page}>
      <section className="settings">
        <Head title={pages[page].title} />
        {(page === "codex" || page === "gh") && <ConnectionPanel kind={page} />}
        {page === "profile" && (
          <>
            <dl>
              <div>
                <dt>이름</dt>
                <dd>Q07K</dd>
              </div>
              <div>
                <dt>프로필 유형</dt>
                <dd>로컬 프로필</dd>
              </div>
            </dl>
          </>
        )}
        {page === "shortcuts" && (
          <dl>
            {shortcuts.map(([action, keys]) => (
              <div key={keys}>
                <dt>{action}</dt>
                <dd>
                  <kbd>{keys}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {page === "library" && (
          <>
            <h3>
              공부 폴더{" "}
              <Hint text="원문을 제외한 학습 키워드와 맥락만 읽습니다." />
            </h3>
            <p>{library.folder}</p>
            <small role="status">
              공부 노트 {library.notes.length}개 · 읽지 못한 파일{" "}
              {library.skipped}개
            </small>
            <div className="actions">
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => reload(true)}
              >
                <FolderOpen />
                폴더 선택
              </Button>
              <Button disabled={busy} onClick={() => reload(false)}>
                <RefreshCw />
                {busy ? "읽는 중" : "새로고침"}
              </Button>
            </div>
          </>
        )}
        {page === "storage" && (
          <>
            <h3>내 원고와 공부 기록</h3>
            <p>{path}</p>
            <div>
              <Button variant="outline" onClick={openFolder}>
                <FolderOpen />
                저장 폴더 열기
              </Button>
            </div>
            <dl>
              <div>
                <dt>원고</dt>
                <dd>Markdown 파일</dd>
              </div>
              <div>
                <dt>활동과 질문</dt>
                <dd>studio.json</dd>
              </div>
              <div>
                <dt>직전 사본</dt>
                <dd>previous 폴더</dd>
              </div>
            </dl>
          </>
        )}
      </section>
    </main>
  );
}
