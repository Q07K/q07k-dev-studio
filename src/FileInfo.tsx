import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X } from "lucide-react";
import { Button, Hint } from "./ui";
import { parseDraft, day, type Draft } from "./model";
import type { Study } from "./study";
import "./fileInfo.css";

export function stamp(time?: number | null) {
  if (!time || !Number.isFinite(new Date(time).getTime())) return "기록 없음";
  return (
    day(time).replaceAll("-", ".") +
    " " +
    new Date(time).toTimeString().slice(0, 8)
  );
}
export function fileStatus(d: Draft) {
  return d.blog?.published
    ? "발행 기록 있음"
    : d.blog?.removed
      ? "공개 취소"
      : "작성 중";
}
function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="fileInfo" aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <Button size="icon" aria-label="닫기" onClick={close}>
          <X size={16} />
        </Button>
      </header>
      <div>{children}</div>
    </dialog>
  );
}
export function FileInfo({
  draft,
  study,
  close,
}: {
  draft: Draft;
  study: Study;
  close: () => void;
}) {
  const versions = study.versions ?? [];
  return (
    <Dialog title="파일 정보" close={close}>
      <h3>{draft.title || "제목 없는 글"}</h3>
      <dl>
        <dt>상태</dt>
        <dd>{fileStatus(draft)}</dd>
        <dt>생성일</dt>
        <dd>{stamp(draft.created)}</dd>
        <dt>
          수정일 <Hint text="원고를 마지막으로 수정한 시각" />
        </dt>
        <dd>{stamp(draft.time)}</dd>
        <dt>
          마지막 작업{" "}
          <Hint text="원고 수정, 버전 저장, Advisor 질문 등 가장 최근 활동 시각" />
        </dt>
        <dd>
          {stamp(
            Math.max(
              draft.time,
              study.workedAt ?? 0,
              versions.at(-1)?.time ?? 0,
              study.finishedAt ?? 0,
            ),
          )}
        </dd>
        <dt>본문</dt>
        <dd>{draft.body.length.toLocaleString()}자</dd>
        <dt>파일 이름</dt>
        <dd>{draft.id}.md</dd>
      </dl>

      {versions.length > 0 && (
        <details>
          <summary>버전 기록 · {versions.length}개</summary>
          {versions
            .map((v, i) => (
              <p key={i}>
                v{i + 1} · {stamp(v.time)} {v.reason}
              </p>
            ))
            .reverse()}
        </details>
      )}
    </Dialog>
  );
}
type Entry = {
  folder: string;
  name: string;
  deleted: number | null;
  header: string | null;
};
function trashItem(item: Entry) {
  try {
    return {
      ...item,
      draft: parseDraft({
        name: item.name,
        text: item.header ?? "",
        revision: "",
      }),
    };
  } catch {
    return { ...item, draft: undefined };
  }
}
export function Trash({ close }: { close: () => void }) {
  const [items, setItems] = useState<ReturnType<typeof trashItem>[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    void invoke<Entry[]>("list_trash")
      .then((rows) =>
        setItems(
          rows
            .map(trashItem)
            .sort((a, b) => (b.deleted ?? 0) - (a.deleted ?? 0)),
        ),
      )
      .catch((e) => setError(String(e)));
  }, []);
  return (
    <Dialog title="휴지통" close={close}>
      <small>로컬 원고만 삭제 · 블로그 발행 글은 유지</small>
      {error ? (
        <p role="alert">{error}</p>
      ) : !items ? (
        <p>불러오는 중…</p>
      ) : !items.length ? (
        <p>삭제한 원고가 없어요.</p>
      ) : (
        items.map(({ name, folder, deleted, draft }) => (
          <section key={folder + "/" + name}>
            <h3>{draft?.title || name}</h3>
            <dl>
              <dt>상태</dt>
              <dd>
                삭제됨{draft?.blog?.published && " · 삭제 당시 발행 기록 있음"}
              </dd>
              <dt>삭제일</dt>
              <dd>{stamp(deleted)}</dd>
              <dt>수정일</dt>
              <dd>{stamp(draft?.time)}</dd>
              <dt>생성일</dt>
              <dd>{stamp(draft?.created)}</dd>
            </dl>
            <details>
              <summary>파일 위치</summary>
              <p>
                trash/{folder}/{name}
              </p>
            </details>
          </section>
        ))
      )}
    </Dialog>
  );
}
