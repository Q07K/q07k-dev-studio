import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { App, initialize } from "./App";
import { StudioBrand } from "./ui";
import { WindowBar } from "./WindowBar";
import type { Workspace } from "./model";
import "./style.css";
import "./study.css";
import "./learning.css";

const root = createRoot(document.getElementById("root")!);
async function start() {
  root.render(
    <>
      <WindowBar />
      <div className="loading" role="status">
        <StudioBrand />
        <p>공부 노트를 읽고 있습니다…</p>
      </div>
    </>,
  );
  try {
    const data = initialize(await invoke<Workspace>("load_workspace"));
    root.render(<App data={data} />);
  } catch (e) {
    root.render(
      <>
        <WindowBar />
        <div className="loading">
          <StudioBrand />
          <h2>작업 공간을 열지 못했습니다.</h2>
          <p>{String(e)}</p>
          <button onClick={() => void invoke("open_folder")}>
            저장 폴더 열기
          </button>{" "}
          · <button onClick={start}>다시 시도</button>
        </div>
      </>,
    );
  }
}
if (
  import.meta.env.DEV &&
  new URLSearchParams(location.search).has("playground")
) {
  void import("./Playground").then(({ Playground }) =>
    root.render(<Playground />),
  );
} else {
  void start();
}
