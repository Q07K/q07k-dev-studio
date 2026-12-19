import { useMemo, useRef, useState } from "react";
import { Check, GitCompare, MessageCircleQuestion } from "./icons";
import { Panel } from "./Panels";
import { Button } from "./ui";
import { when, type Draft } from "./model";
import {
  revisitTitle,
  type Study,
  type ChatTurn,
  type Citation,
} from "./study";
import { canRecord, changes, reviewRequest, snapshot } from "./versions";
import "./versions.css";

export function VersionPanel({
  draft,
  study,
  save,
  flush,
  openTurn,
  review,
  initial,
}: {
  draft: Draft;
  study: Study;
  save: (patch: Partial<Study>) => void;
  flush: () => Promise<boolean>;
  openTurn: (turn: ChatTurn) => void;
  review: (question: string, citation: Citation, number: number) => void;
  initial?: number;
}) {
  const versions = study.versions ?? [];
  const latest = versions.at(-1);
  const [number, setNumber] = useState(initial || versions.length || 1);
  const [base, setBase] = useState<number>();
  const [reason, setReason] = useState("");
  const [range, setRange] = useState<[number, number]>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const version = versions[number - 1];
  const dirty = canRecord(draft, latest);
  const changed =
    version && (version.body !== draft.body || version.title !== draft.title);
  const comparison = changed && (base ?? 0) === 0 ? 0 : base || number - 1;
  const compareLive = comparison === 0 && changed;
  const from = compareLive ? version : versions[comparison - 1];
  const to = compareLive ? draft : version;
  const diff = useMemo(
    () => (from && to && from !== to ? changes(from.body, to.body) : []),
    [from, to],
  );
  const request = useMemo(
    () =>
      version &&
      reviewRequest(
        version,
        number,
        range?.[0] ?? 0,
        range?.[1] ?? version.body.length,
      ),
    [version, number, range],
  );
  const reviews =
    study.chat?.filter(
      (t) => t.reviewVersion === number || t.feedbackVersion === number,
    ) ?? [];
  function choose(n: number) {
    setNumber(n);
    setBase(undefined);
    setRange(undefined);
  }
  async function persist() {
    setBusy(true);
    const ok = await flush();
    setBusy(false);
    setFailed(!ok);
    return ok && !!root.current;
  }
  async function record() {
    if (!dirty || busy) return;
    save({ versions: [...versions, snapshot(draft, reason)] });
    choose(versions.length + 1);
    setReason("");
    await persist();
  }
  return (
    <Panel tool="versions" privacy="비공개 · 버전과 검토 대화">
      <div ref={root} className="versionBox">
        {(dirty || !latest) && (
          <>
            <input
              className="field"
              aria-label="버전 메모"
              maxLength={120}
              placeholder={
                latest ? "무엇이 달라졌나요? (선택)" : "버전 메모 (선택)"
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              variant="primary"
              disabled={!dirty || busy || failed}
              onClick={record}
            >
              v{versions.length + 1}로 남기기
            </Button>
          </>
        )}
        {failed ? (
          <>
            <small role="alert">
              저장하지 못했어요. 이 창에서 다시 시도하세요.
            </small>
            <Button
              variant="outline"
              size="sm"
              onClick={persist}
              disabled={busy}
            >
              저장 다시 시도
            </Button>
          </>
        ) : busy ? (
          <small role="status">저장 중…</small>
        ) : (
          latest &&
          !dirty &&
          draft.body.trim() && (
            <small className="versionMatch">
              <Check /> 현재 글 · v{versions.length} 저장됨
            </small>
          )
        )}
      </div>
      {version && !failed && (
        <>
          <select
            className="field"
            aria-label="저장한 버전"
            value={number}
            disabled={busy}
            onChange={(e) => choose(+e.target.value)}
          >
            {versions
              .map((v, i) => (
                <option key={i} value={i + 1}>
                  v{i + 1} · {when(v.time)}
                  {v.reason && " · " + v.reason}
                </option>
              ))
              .reverse()}
          </select>
          {version.reason && <p className="versionMemo">{version.reason}</p>}
          {reviews.length > 0 && (
            <div className="versionBox">
              <strong>v{number}에서 이어진 대화</strong>
              {reviews.map((t) => (
                <button
                  className="versionLink"
                  key={t.id}
                  onClick={() => openTurn(t)}
                >
                  <MessageCircleQuestion />{" "}
                  <span>
                    {t.feedbackVersion
                      ? "원고 피드백 · " + t.question
                      : t.answer
                        ? revisitTitle(t)
                        : t.citations?.[0]?.text}
                  </span>
                </button>
              ))}
            </div>
          )}
          {from && from !== to && (
            <div className="versionBox">
              <div className="versionCompare">
                <GitCompare />
                <select
                  aria-label="변경 내용 비교"
                  value={comparison}
                  onChange={(e) => setBase(+e.target.value)}
                >
                  {changed && (
                    <option value={0}>
                      v{number} →{" "}
                      {dirty || !draft.body.trim()
                        ? "작성 중"
                        : "v" + versions.length}
                    </option>
                  )}
                  {versions.slice(0, number - 1).map((_, i) => (
                    <option key={i} value={i + 1}>
                      v{i + 1} → v{number}
                    </option>
                  ))}
                </select>
              </div>
              <div className="versionDiff">
                {from.title !== to.title && (
                  <>
                    <del>− 제목 · {from.title || "제목 없음"}</del>
                    <ins>+ 제목 · {to.title || "제목 없음"}</ins>
                  </>
                )}
                {diff.map(({ removed, added }, i) => (
                  <div key={i}>
                    {!!removed.length && (
                      <del>{removed.map((s) => "− " + s).join("\n")}</del>
                    )}
                    {!!added.length && (
                      <ins>{added.map((s) => "+ " + s).join("\n")}</ins>
                    )}
                  </div>
                ))}
                {!diff.length && from.title === to.title && (
                  <small>두 버전이 같아요.</small>
                )}
              </div>
            </div>
          )}
          <div className="versionBox">
            <strong>
              v{number} · {version.title || "제목 없는 글"}
            </strong>

            <textarea
              key={number}
              className="field"
              rows={5}
              readOnly
              aria-label="저장한 원문"
              value={version.body}
              onSelect={(e) => {
                const { selectionStart: a, selectionEnd: b } = e.currentTarget;
                setRange(a === b ? undefined : [a, b]);
              }}
            />
            <small aria-live="polite">
              {!request?.fits
                ? "전송할 구절을 짧게 선택하세요. 질문과 인용을 합쳐 4,000자까지 보낼 수 있어요."
                : (range ? "선택 구절" : "본문 전체") +
                  " " +
                  request.citation.text.length.toLocaleString() +
                  "자 · Codex로 전송"}
            </small>
            <Button
              size="sm"
              variant="outline"
              disabled={!request?.fits || busy || failed}
              onClick={async () => {
                if (request?.fits && (await persist()))
                  review(request.question, request.citation, number);
              }}
            >
              <MessageCircleQuestion />
              {range ? "선택 구절" : "본문 전체"}로 검토 질문 하나 받기
            </Button>
          </div>
        </>
      )}
    </Panel>
  );
}
