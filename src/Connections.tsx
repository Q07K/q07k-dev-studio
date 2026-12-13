import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderOpen, RefreshCw, CheckCircle2, Globe } from "lucide-react";
import { Button } from "./ui";

type Paths = { codex: string | null; gh: string | null; blog: string | null };
type Status = {
  version: string;
  pages: "off" | "legacy" | "workflow";
  initial: boolean;
  workflow: boolean | null;
};
export function ConnectionPanel({ kind }: { kind: "codex" | "gh" }) {
  const ai = kind === "codex";
  const [paths, setPaths] = useState<Paths>();
  const [status, setStatus] = useState<Status>();
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    invoke<Paths>("connections")
      .then(setPaths)
      .catch((e) => setError(String(e)));
  }, []);
  async function task(label: string, fn: () => Promise<void>) {
    setError("");
    setBusy(label);
    setInfo("");
    setStatus(undefined);
    setConfirm(false);
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  const select = (name: keyof Paths, reset = false) =>
    task("연결 경로 선택 중", async () => {
      setPaths(await invoke<Paths>("choose_connection", { kind: name, reset }));
    });
  const check = (login = false) =>
    task(
      login ? "브라우저에서 로그인을 완료하세요." : "연결 확인 중…",
      async () => {
        if (ai) setInfo(await invoke<string>("check_codex", { login }));
        else setStatus(await invoke<Status>("check_blog"));
      },
    );
  const pages = () =>
    task("Pages 설정 중…", async () => {
      await invoke("enable_pages");
      setStatus(await invoke<Status>("check_blog"));
    });
  return (
    <>
      <p>
        {ai
          ? "편집기에서 장면을 설명하면 Codex로 썸네일과 본문 그림을 만듭니다."
          : "이 PC의 gh 인증으로 원고를 Q07K.dev Blog에 발행합니다."}
      </p>
      <h3>실행 파일</h3>
      <div className="connectionRow">
        <span>{paths?.[kind] || kind + ".exe · 자동 찾기"}</span>
        <Button
          variant="outline"
          size="sm"
          disabled={!!busy}
          onClick={() => select(kind)}
        >
          <FolderOpen />
          파일 선택
        </Button>
        {paths?.[kind] && (
          <Button
            size="sm"
            disabled={!!busy}
            onClick={() => select(kind, true)}
          >
            자동 찾기
          </Button>
        )}
      </div>
      {ai ? (
        <>
          <h3>썸네일 스타일</h3>
          <div className="styleSwatch">
            <span>크림색 모눈종이 · 갈색 색연필</span>
            <i />
            <i />
            <i />
          </div>
          <p>
            글에서 다루는 문제를 한 장면으로 그립니다. 그림의 중심에 주인공과
            소품을 두고 글자는 넣지 않습니다.
          </p>
          <small>
            그림을 만들 때 입력한 장면 설명을 전송합니다. Codex의 로그인과 사용
            한도를 그대로 사용합니다.
          </small>
        </>
      ) : (
        <>
          <h3>Blog 저장소</h3>
          <div className="connectionRow">
            <span>{paths?.blog || "q07k-dev-blog 폴더를 선택하세요."}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={!!busy}
              onClick={() => select("blog")}
            >
              <FolderOpen />
              폴더 선택
            </Button>
          </div>
          <dl>
            <div>
              <dt>계정</dt>
              <dd>Q07K</dd>
            </div>
            <div>
              <dt>발행 대상</dt>
              <dd>Q07K/q07k-dev-blog · main</dd>
            </div>
            <div>
              <dt>배포 방식</dt>
              <dd>GitHub Actions → Pages</dd>
            </div>
          </dl>
          <small>
            기존 개인 계정만 사용합니다. Studio는 인증 토큰을 저장하거나 계정을
            전환하지 않습니다.
          </small>
        </>
      )}
      <div className="actions mt-3">
        <Button variant="primary" disabled={!!busy} onClick={() => check()}>
          <RefreshCw />
          연결 확인
        </Button>
        {ai && (
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={() => check(true)}
          >
            브라우저로 로그인
          </Button>
        )}
      </div>
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p className="integrationError" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="connectionOk">
          <CheckCircle2 />
          {info}
        </p>
      )}
      {status && (
        <>
          <p role="status" className="connectionOk">
            <CheckCircle2 />
            {status.version} · Q07K 인증 확인
          </p>
          <p>
            GitHub Pages ·{" "}
            {status.pages === "workflow"
              ? "Actions 연결됨"
              : status.pages === "off"
                ? "사용 안 함"
                : "브랜치에서 배포 중"}
          </p>
          {status.initial && (
            <small>
              첫 발행 시 사이트 파일과 배포 워크플로를 함께 검토합니다. 예시
              글은 제외합니다.
            </small>
          )}
          {status.initial && status.workflow === false && (
            <div className="toolStack notice">
              <strong>첫 발행에 workflow 권한이 필요합니다.</strong>
              <p>
                배포 파일을 올리려면 gh에 워크플로 수정 권한을 추가해야 합니다.
                이 권한은 계정의 다른 저장소에도 적용될 수 있습니다. GitHub 인증
                창에서 Q07K 계정인지 확인한 뒤 승인하세요.
              </p>
              <div>
                <Button
                  variant="outline"
                  onClick={() =>
                    task("GitHub CLI 창에서 인증을 마치세요.", async () => {
                      await invoke("request_workflow");
                      setStatus(await invoke<Status>("check_blog"));
                    })
                  }
                >
                  GitHub에서 권한 요청
                </Button>
              </div>
            </div>
          )}
          {status.initial && status.workflow === true && (
            <small>
              배포 파일을 올릴 수 있는 workflow 권한을 확인했습니다.
            </small>
          )}
          {status.initial && status.workflow === null && (
            <small>
              현재 인증 방식에서는 workflow 권한을 미리 확인할 수 없습니다.
            </small>
          )}
          {status.pages !== "workflow" && (
            <div className="actions">
              {confirm ? (
                <>
                  <p>
                    공개 저장소 Q07K/q07k-dev-blog의 Pages를 GitHub Actions
                    방식으로 설정합니다. 글은 발행하지 않습니다.
                  </p>
                  <Button variant="outline" onClick={() => setConfirm(false)}>
                    취소
                  </Button>
                  <Button variant="primary" onClick={pages}>
                    설정 적용
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => setConfirm(true)}>
                  <Globe />
                  Pages 설정
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
