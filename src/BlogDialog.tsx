import { GuideButton } from "./Guide";
import { invalidateLimits } from "./limitsStore";
import { imageBlock, words } from "./learning";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Check,
  ImagePlus,
  Send,
  Sparkles,
  X,
  RefreshCw,
  Copy,
  PencilLine,
  Link2,
  Trash2,
} from "./icons";
import {
  publicationChange,
  publicationResult,
  type PublicationAction,
  type Draft,
  type BlogDraft,
} from "./model";
import { Button, ThumbnailStyle } from "./ui";

export function ArtworkImage({
  id,
  name,
  alt,
}: {
  id: string;
  name: string;
  alt: string;
}) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true;
    setSrc("");
    invoke<string>("load_art", { id, name })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc("failed");
      });
    return () => {
      active = false;
    };
  }, [id, name]);
  return !src ? (
    <span>그림 불러오는 중…</span>
  ) : src === "failed" ? (
    <span role="alert">그림을 찾을 수 없습니다.</span>
  ) : (
    <img src={src} alt={alt} />
  );
}
type Review = {
  reading?: {
    added: [string, string][];
    removed: [string, string][];
    upgraded: string[];
  };
  markdown: string;
  files: string[];
  deleted: string[];
  token: string;
  initial: boolean;
};
const url = "https://q07k.github.io/q07k-dev-blog/posts/";
const label = {
  paths: "연결만 반영",
  create: "공개 발행",
  update: "수정 반영",
  move: "주소 변경",
  remove: "공개 삭제",
};
export function BlogDialog({
  reading,
  tool,
  initialScene,
  thumbnail,
  knownTags,
  draft,
  change,
  insert,
  close,
  flush,
}: {
  tool: "images" | "publish";
  reading: import("./topics").PublicReading;
  initialScene: string;
  thumbnail: boolean;
  knownTags: string[];
  draft: Draft;
  change: (data: BlogDraft) => void;
  insert: (text: string) => void;
  close: () => void;
  flush: () => Promise<boolean>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const blog = draft.blog ?? {
    slug: "",
    topics: "",
    description: "",
    images: [],
  };
  const patch = (fields: Partial<BlogDraft>) => change({ ...blog, ...fields });
  const thumb = thumbnail;
  const [selected, setSelected] = useState(
    (thumbnail && blog.thumbnail) || blog.images[0],
  );
  const [alt, setAlt] = useState("");
  const [scene, setScene] = useState(initialScene.slice(0, 1500));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review>();
  const [confirmed, setConfirmed] = useState(false);
  const [deployment, setDeployment] = useState("");
  const images = tool === "images";
  const published = blog.published;
  const record = published ?? blog.removed;
  const [action, setAction] = useState<PublicationAction | null>(
    record ? null : "create",
  );
  const [address, setAddress] = useState(published?.slug ?? "");
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (error)
      ref.current
        ?.querySelector('[role="alert"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [error]);
  function select(next: PublicationAction | null) {
    setAction(next);
    setAddress(published?.slug ?? "");
    setReview(undefined);
    setConfirmed(false);
    setError("");
    ref.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function task(label: string, fn: () => Promise<void>) {
    setError("");
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  function generate(pick = false) {
    void task(
      pick
        ? "PNG를 선택하세요."
        : "그림을 만드는 중입니다. 몇 분 걸릴 수 있어요.",
      async () => {
        const name = pick
          ? await invoke<string | null>("import_art", { id: draft.id })
          : await invoke<string>("generate_art", {
              id: draft.id,
              thumbnail: thumb,
              scene,
            }).finally(invalidateLimits);
        if (!name) return;
        patch({ images: [name, ...blog.images.filter((n) => n !== name)] });
        setSelected(name);
      },
    );
  }
  function send() {
    if (!action) return;
    void task(
      review ? "GitHub로 전송 중…" : "저장한 원고와 GitHub 확인 중…",
      async () => {
        if (!(await flush()))
          throw Error("원고 저장에 실패했습니다. 저장 상태를 확인하세요.");
        const change = publicationChange(draft, action, address, reading);
        if (!review) {
          setReview(await invoke<Review>("review_post", { change }));
          setConfirmed(false);
          ref.current?.scrollTo(0, 0);
        } else if (confirmed) {
          setSending(true);
          setConfirmed(false);
          try {
            const sha = await invoke<string>("publish_post", {
              change,
              token: review.token,
            });
            patch(publicationResult(change, sha));
            select(null);
            setDeployment(
              "GitHub에 전송했습니다. 배포가 끝나야 공개 페이지에 반영됩니다.",
            );
            if (!(await flush()))
              throw Error(
                "GitHub 전송은 완료됐지만 발행 기록을 저장하지 못했습니다. 원고 저장을 다시 시도하세요.",
              );
          } finally {
            setSending(false);
          }
        }
      },
    );
  }
  const working = !!busy;
  return (
    <dialog
      ref={ref}
      data-sending={sending || undefined}
      className="blogDialog"
      aria-labelledby="blog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!working) close();
      }}
    >
      <header>
        <h2 id="blog-title">
          {images
            ? thumb
              ? "썸네일"
              : "본문 이미지"
            : !action
              ? "발행 관리"
              : review
                ? label[action] + " 전 확인"
                : action === "create"
                  ? "블로그 발행"
                  : action === "update"
                    ? "공개 글 수정"
                    : label[action]}
        </h2>
        {!images && (
          <GuideButton
            chapter="publish"
            section={review ? 2 : action === "create" ? 1 : 0}
          />
        )}
        <Button
          size="icon"
          aria-label="닫기"
          disabled={working}
          onClick={close}
        >
          <X />
        </Button>
      </header>
      {images ? (
        <div className="artWorkspace">
          <div className="toolStack">
            {thumb && <ThumbnailStyle />}
            <label>
              장면 설명
              <textarea
                maxLength={1500}
                rows={5}
                className="field"
                disabled={working}
                value={scene}
                onChange={(e) => setScene(e.target.value)}
                placeholder={
                  thumb
                    ? "예) 고양이가 두 줄의 끝을 한 데이터베이스에 연결하는 장면"
                    : "예) 요청이 캐시와 원본 서버로 나뉘어 흐르는 모습"
                }
              />
            </label>
            <Button
              variant="primary"
              disabled={!scene.trim() || working}
              onClick={() => generate()}
            >
              <Sparkles />
              {busy.startsWith("그림") ? "생성 중…" : "Codex로 생성"}
            </Button>
            <Button
              variant="outline"
              disabled={working}
              onClick={() => generate(true)}
            >
              <ImagePlus />
              PNG 가져오기
            </Button>
            <small>Codex 전송 항목 · 장면 설명, 그림 스타일</small>
          </div>
          <div className="toolStack">
            <div className="artBoard">
              {selected ? (
                <ArtworkImage
                  key={selected}
                  id={draft.id}
                  name={selected}
                  alt="선택한 그림"
                />
              ) : (
                <ImagePlus aria-hidden="true" />
              )}
            </div>
            {blog.images.length > 0 && (
              <div className="artStrip">
                {blog.images.map((name, i) => (
                  <button
                    key={name}
                    aria-label={"그림 " + (i + 1)}
                    aria-pressed={selected === name}
                    disabled={working}
                    onClick={() => setSelected(name)}
                  >
                    <ArtworkImage id={draft.id} name={name} alt="" />
                    {blog.thumbnail === name && <Check />}
                  </button>
                ))}
              </div>
            )}
            {selected &&
              (thumb ? (
                <div className="actions">
                  <Button
                    disabled={working || blog.thumbnail === selected}
                    variant="outline"
                    onClick={() => patch({ thumbnail: selected })}
                  >
                    <Check />
                    {blog.thumbnail === selected
                      ? "사용 중인 썸네일"
                      : "썸네일로 사용"}
                  </Button>
                  {blog.thumbnail && (
                    <Button
                      disabled={working}
                      onClick={() => patch({ thumbnail: undefined })}
                    >
                      썸네일 해제
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <label>
                    이미지 설명 · 선택
                    <input
                      className="field"
                      maxLength={180}
                      placeholder="그림을 보지 않아도 이해할 수 있도록 적어 주세요."
                      value={alt}
                      onChange={(e) => setAlt(e.target.value)}
                    />
                  </label>
                  <Button
                    disabled={working}
                    variant="outline"
                    onClick={() => insert(imageBlock(selected, alt))}
                  >
                    커서 위치에 삽입
                  </Button>
                </>
              ))}
          </div>
        </div>
      ) : !action && record ? (
        <div className="toolStack">
          <div className="publishSummary">
            <div>
              <strong>
                {blog.publicTitle?.trim() || draft.title || "제목 없는 글"}
              </strong>
              <p>
                {published ? "글 주소" : "삭제 요청한 주소"} · {url}
                {record.slug}/
              </p>
              <small>커밋 {record.pathsSha ?? record.sha}</small>
            </div>
          </div>
          <p role="status">
            {deployment ||
              (published
                ? "마지막으로 전송한 글의 배포 상태를 확인하세요."
                : "공개 삭제를 전송했습니다. Studio 원고는 그대로 남아 있습니다.")}
          </p>
          <div className="actions">
            <Button
              variant="outline"
              disabled={working}
              onClick={() =>
                void task("배포 확인 중…", async () =>
                  setDeployment(
                    await invoke<string>("deployment_status", {
                      sha: record.pathsSha ?? record.sha,
                    }),
                  ),
                )
              }
            >
              <RefreshCw />
              상태 확인
            </Button>
            {published && (
              <Button
                disabled={working}
                onClick={() =>
                  void task("복사 중…", () =>
                    navigator.clipboard.writeText(url + published.slug + "/"),
                  )
                }
              >
                <Copy />글 주소 복사
              </Button>
            )}
          </div>
          {published ? (
            <div className="publicationChoices">
              <Button
                variant="outline"
                disabled={working}
                onClick={() => select("update")}
              >
                <PencilLine />글 수정
              </Button>
              <span>
                현재 원고와 요약, 태그, 이미지와 이어 읽기를 반영합니다.
              </span>
              {reading && (
                <>
                  <Button
                    variant="outline"
                    disabled={working}
                    onClick={() => select("paths")}
                  >
                    <Link2 />
                    연결만 반영
                  </Button>
                  <span>
                    공개 본문은 그대로 두고 이 글에서 오가는 이어 읽기만
                    바꿉니다.
                  </span>
                </>
              )}
              <Button
                variant="outline"
                disabled={working}
                onClick={() => select("move")}
              >
                <Link2 />
                주소 변경
              </Button>
              <span>
                공개된 글만 새 주소로 옮깁니다. 원고 수정분은 제외합니다.
              </span>
              <Button
                variant="outline"
                className="removePublic"
                disabled={working}
                onClick={() => select("remove")}
              >
                <Trash2 />
                공개 삭제
              </Button>
              <span>블로그에서 글과 주소를 내립니다. 원고는 보관합니다.</span>
            </div>
          ) : (
            <Button
              variant="primary"
              disabled={working}
              onClick={() => select("create")}
            >
              다시 발행
            </Button>
          )}
        </div>
      ) : (
        action && (
          <>
            {action === "paths" ? (
              <div className="publishSummary">
                <div>
                  <strong>이어 읽기 · /posts/{published?.slug}/</strong>
                  <p>
                    글 관계도에서 연결한 글 중 발행된 글만 반영합니다. 원고와
                    이미지의 수정 내용은 보내지 않습니다.
                  </p>
                </div>
              </div>
            ) : action === "move" || action === "remove" ? (
              <div className="toolStack">
                <div className="publishSummary">
                  <div>
                    <strong>
                      {action === "move" ? "기존 주소" : "삭제할 공개 주소"}
                    </strong>
                    <p>
                      {url}
                      {published?.slug}/
                    </p>
                    {action === "move" && review && (
                      <>
                        <strong>새 주소</strong>
                        <p>
                          {url}
                          {address.trim()}/
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <p className="notice">
                  {action === "move"
                    ? "공개된 원문을 그대로 옮깁니다. 기존 주소는 연결되지 않으며 새 주소에 이전 댓글이 표시되지 않을 수 있습니다."
                    : "배포 후 블로그에서 글과 주소가 사라집니다. Studio 원고, 공개 이미지, Git 기록과 댓글은 남습니다."}{" "}
                  이어 읽기는 자동으로 정리됩니다. 본문에 직접 넣은 링크는 따로
                  확인하세요.
                </p>
              </div>
            ) : (
              <div className="publishSummary">
                {blog.thumbnail && (
                  <ArtworkImage
                    id={draft.id}
                    name={blog.thumbnail}
                    alt="글 썸네일"
                  />
                )}
                <div>
                  <strong>
                    {blog.publicTitle?.trim() || draft.title || "제목 없는 글"}
                  </strong>
                  <p>Q07K.dev Blog · Q07K · main</p>
                  {action === "update" && (
                    <p>
                      {url}
                      {published?.slug}/
                    </p>
                  )}
                  {!blog.thumbnail && <small>기본 썸네일 사용</small>}
                </div>
              </div>
            )}
            {review ? (
              <div className="toolStack">
                {review.initial && (
                  <p className="notice">
                    첫 발행입니다. 사이트 코드와 배포 설정을 함께 올립니다. 예시
                    글은 제외합니다.
                  </p>
                )}
                {review.reading &&
                  review.reading.added.length + review.reading.removed.length >
                    0 && (
                    <div className="publishSummary">
                      <div>
                        <strong>
                          블로그 이어 읽기 · 화살표 방향으로 이동합니다
                        </strong>
                        <ul>
                          {review.reading.removed.map(([from, to]) => (
                            <li key={`-${from}/${to}`}>
                              해제 · {from} → {to}
                            </li>
                          ))}
                          {review.reading.added.map(([from, to]) => (
                            <li key={`+${from}/${to}`}>
                              추가 · {from} → {to}
                            </li>
                          ))}
                        </ul>
                        {review.reading.upgraded.length > 0 && (
                          <p>
                            첫 연결을 표시하기 위해 블로그 글 화면과 스타일도
                            함께 업데이트합니다. 변경 파일을 확인하세요.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                <details open>
                  <summary>
                    변경 파일 {review.files.length + review.deleted.length}개
                  </summary>
                  <ul>
                    {review.deleted.map((f) => (
                      <li key={f}>삭제 · {f}</li>
                    ))}
                    {review.files.map((f) => (
                      <li key={f}>
                        {review.reading?.upgraded.includes(f) ||
                        (action === "update" && f.startsWith("src/posts/"))
                          ? "수정"
                          : f === "src/_data/readingPaths.json"
                            ? "이어 읽기"
                            : "추가"}{" "}
                        · {f}
                      </li>
                    ))}
                  </ul>
                </details>
                {action !== "paths" && <pre>{review.markdown}</pre>}
                <div className="artStrip">
                  {review.files
                    .filter((f) => f.startsWith("src/assets/studio-"))
                    .map((file) => (
                      <ArtworkImage
                        key={file}
                        id={draft.id}
                        name={file.slice(11)}
                        alt="공개할 이미지"
                      />
                    ))}
                </div>
                <label className="approval">
                  <input
                    type="checkbox"
                    disabled={working}
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  {action === "paths"
                    ? "위 연결과 변경 파일을 확인했습니다. 공개 저장소에 반영합니다."
                    : action === "remove"
                      ? "위 주소와 공개 원문을 확인했습니다. 블로그에서 이 글을 내립니다."
                      : action === "move"
                        ? "두 주소를 확인했습니다. 기존 주소를 삭제하고 새 주소로 배포합니다."
                        : "본문과 첨부 파일을 확인했습니다. 공개 저장소에 커밋하고 배포를 시작합니다."}
                </label>
              </div>
            ) : action === "move" ? (
              <label>
                새 글 주소
                <input
                  className="field"
                  maxLength={90}
                  disabled={working}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
                <small>
                  {url}
                  {address.trim() || "…"}/
                </small>
              </label>
            ) : (
              action !== "remove" &&
              action !== "paths" && (
                <div className="toolStack">
                  {action === "create" && (
                    <>
                      <label>
                        글 주소
                        <input
                          className="field"
                          maxLength={90}
                          disabled={working}
                          placeholder="cache-keys"
                          value={blog.slug}
                          onChange={(e) => patch({ slug: e.target.value })}
                        />
                      </label>
                      <small>
                        {url}
                        {blog.slug || "…"}/
                      </small>
                    </>
                  )}
                  <label>
                    요약
                    <textarea
                      rows={3}
                      className="field"
                      disabled={working}
                      placeholder="목록과 글 첫 문단에 보여 줄 핵심 내용을 적어 주세요."
                      value={blog.description}
                      onChange={(e) => patch({ description: e.target.value })}
                    />
                  </label>
                  <label>
                    태그
                    <input
                      className="field"
                      disabled={working}
                      placeholder="HTTP, 캐시"
                      value={blog.topics}
                      onBlur={(e) =>
                        patch({
                          topics: words(e.target.value, knownTags).join(", "),
                        })
                      }
                      onChange={(e) => patch({ topics: e.target.value })}
                    />
                  </label>
                  <small>
                    {reading &&
                      "공개된 글끼리만 글 끝에 이어 읽기가 표시됩니다. "}
                    학습 키워드와 개인 기록은 제외합니다.
                  </small>
                </div>
              )
            )}
            <div className="actions justify-end">
              {(review || record) && (
                <Button
                  disabled={working}
                  onClick={() => {
                    if (review) setReview(undefined);
                    else select(null);
                    setConfirmed(false);
                    setError("");
                    ref.current?.scrollTo(0, 0);
                  }}
                >
                  돌아가기
                </Button>
              )}
              <Button
                variant="primary"
                className={
                  action === "remove" && review ? "confirmRemoval" : ""
                }
                disabled={
                  working ||
                  (!!review && !confirmed) ||
                  (action === "move" &&
                    (!address.trim() || address.trim() === published?.slug))
                }
                onClick={send}
              >
                {action === "remove" ? <Trash2 /> : <Send />}
                {review
                  ? label[action]
                  : action === "create"
                    ? "발행 전 검토"
                    : label[action] + " 전 검토"}
              </Button>
            </div>
          </>
        )
      )}
      {working && <p role="status">{busy}</p>}
      {error && (
        <p className="integrationError" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
