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
} from "lucide-react";
import { publication, type Draft, type BlogDraft } from "./model";
import { Button } from "./ui";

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
  markdown: string;
  files: string[];
  token: string;
  initial: boolean;
};
const url = "https://q07k.github.io/q07k-dev-blog/posts/";
export function BlogDialog({
  tool,
  draft,
  change,
  insert,
  close,
  flush,
}: {
  tool: "images" | "publish";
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
  const [thumb, setThumb] = useState(!blog.thumbnail);
  const [selected, setSelected] = useState(blog.thumbnail || blog.images[0]);
  const [alt, setAlt] = useState("");
  const [scene, setScene] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review>();
  const [confirmed, setConfirmed] = useState(false);
  const [deployment, setDeployment] = useState("");
  const images = tool === "images";
  const published = blog.published;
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
            });
        if (!name) return;
        patch({ images: [name, ...blog.images.filter((n) => n !== name)] });
        setSelected(name);
      },
    );
  }
  function send() {
    void task(
      review ? "GitHub로 전송 중…" : "저장한 원고와 GitHub 확인 중…",
      async () => {
        if (!(await flush()))
          throw Error("원고 저장에 실패했습니다. 저장 상태를 확인하세요.");
        const post = publication(draft);
        if (!review) {
          setReview(await invoke<Review>("review_post", { post }));
          setConfirmed(false);
          ref.current?.scrollTo(0, 0);
        } else if (confirmed) {
          const sha = await invoke<string>("publish_post", {
            post,
            token: review.token,
          });
          patch({ published: { slug: post.slug, sha } });
          setDeployment("GitHub에 전송했습니다. 배포 상태를 확인하세요.");
          setReview(undefined);
        }
      },
    );
  }
  const working = !!busy;
  return (
    <dialog
      ref={ref}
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
            ? "원고 이미지"
            : published
              ? "배포 상태"
              : review
                ? "공개할 내용 확인"
                : "블로그 발행"}
        </h2>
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
            <div className="modes">
              {["썸네일", "본문 이미지"].map((label, i) => (
                <Button
                  key={label}
                  variant={thumb === (i === 0) ? "outline" : "ghost"}
                  size="sm"
                  disabled={working}
                  onClick={() => setThumb(!i)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <p>
              {thumb
                ? "크림색 모눈종이 위에 갈색 색연필과 파스텔로 문제의 한 장면을 그립니다."
                : "개념이나 순서를 설명하는 가로형 삽화를 만듭니다."}
            </p>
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
            <small>
              위 설명과 그림 스타일을 Codex에 보냅니다. 생성한 그림은 이 원고에
              보관합니다.
            </small>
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
                <>
                  <ImagePlus />
                  <span>생성한 그림이 여기에 표시됩니다.</span>
                </>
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
                    이미지 설명
                    <input
                      className="field"
                      maxLength={180}
                      placeholder="그림을 보지 않아도 이해할 수 있도록 적어 주세요."
                      value={alt}
                      onChange={(e) => setAlt(e.target.value)}
                    />
                  </label>
                  <Button
                    disabled={working || !alt.trim()}
                    variant="outline"
                    onClick={() =>
                      insert(
                        "\n\n![" +
                          alt.trim().replace(/[\[\]\\]/g, "") +
                          "](/assets/" +
                          selected +
                          ")\n\n",
                      )
                    }
                  >
                    커서 위치에 삽입
                  </Button>
                </>
              ))}
          </div>
        </div>
      ) : published ? (
        <div className="toolStack">
          <h3>{draft.title}</h3>
          <p role="status">{deployment || "GitHub에 전송된 글입니다."}</p>
          <p>
            {url}
            {published.slug}/
          </p>
          <small>커밋 {published.sha}</small>
          <div className="actions">
            <Button
              variant="outline"
              disabled={working}
              onClick={() =>
                void task("배포 확인 중…", async () =>
                  setDeployment(
                    await invoke<string>("deployment_status", {
                      sha: published.sha,
                    }),
                  ),
                )
              }
            >
              <RefreshCw />
              상태 확인
            </Button>
            <Button
              onClick={() =>
                void task("복사 중…", () =>
                  navigator.clipboard.writeText(url + published.slug + "/"),
                )
              }
            >
              <Copy />글 주소 복사
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="publishSummary">
            {blog.thumbnail && (
              <ArtworkImage
                id={draft.id}
                name={blog.thumbnail}
                alt="글 썸네일"
              />
            )}
            <div>
              <strong>{draft.title || "제목 없는 글"}</strong>
              <p>Q07K.dev Blog · Q07K · main</p>
              {!blog.thumbnail && <small>기본 썸네일 사용</small>}
            </div>
          </div>
          {review ? (
            <div className="toolStack">
              {review.initial && (
                <p className="notice">
                  첫 발행입니다. 사이트 코드와 배포 설정을 함께 올립니다. 예시
                  글은 제외합니다.
                </p>
              )}
              <details open>
                <summary>공개 파일 {review.files.length}개</summary>
                <ul>
                  {review.files.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </details>
              <pre>{review.markdown}</pre>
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
                본문과 첨부 파일을 확인했습니다. 공개 저장소에 커밋하고 배포를
                시작합니다.
              </label>
            </div>
          ) : (
            <div className="toolStack">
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
                  onChange={(e) => patch({ topics: e.target.value })}
                />
              </label>
              <small>
                태그는 쉼표로 구분합니다. 참고 노트와 개인 기록은 제외되며
                본문에 직접 쓴 내용은 공개됩니다.
              </small>
            </div>
          )}
          <div className="actions justify-end">
            {review && (
              <Button
                disabled={working}
                onClick={() => {
                  setReview(undefined);
                  setError("");
                }}
              >
                돌아가기
              </Button>
            )}
            <Button
              variant="primary"
              disabled={working || (!!review && !confirmed)}
              onClick={send}
            >
              <Send />
              {review ? "공개 발행" : "발행 전 검토"}
            </Button>
          </div>
        </>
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
