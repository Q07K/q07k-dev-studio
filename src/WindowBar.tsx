import { useEffect, useState, type ReactNode } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export function WindowBar({ children }: { children?: ReactNode }) {
  return (
    <header className="bar" data-tauri-drag-region="deep">
      {children}
      {isTauri() && <WindowControls />}
    </header>
  );
}

function WindowControls() {
  const [win] = useState(() => getCurrentWindow());
  const [maximized, setMaximized] = useState(false);
  const sizeLabel = maximized ? "이전 크기로 복원" : "최대화";

  useEffect(() => {
    const sync = () => void win.isMaximized().then(setMaximized);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [win]);

  return (
    <div className="window-controls" role="group" aria-label="창 제어">
      <button
        title="최소화"
        aria-label="최소화"
        onClick={() => void win.minimize()}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M1 6.5h10" />
        </svg>
      </button>
      <button
        title={sizeLabel}
        aria-label={sizeLabel}
        onClick={() => void win.toggleMaximize()}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          {maximized ? (
            <path d="M3.5 3.5v-2h7v7h-2 M1.5 3.5h7v7h-7z" />
          ) : (
            <rect x="1.5" y="1.5" width="9" height="9" rx="0.75" />
          )}
        </svg>
      </button>
      {/* Request a normal close so the editor can flush pending changes first. */}
      <button
        className="window-close"
        title="닫기"
        aria-label="창 닫기"
        onClick={() => void win.close()}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="m1.25 1.25 9.5 9.5m0-9.5-9.5 9.5" />
        </svg>
      </button>
    </div>
  );
}
