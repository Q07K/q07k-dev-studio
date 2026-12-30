import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Scan,
  MessagesSquare,
  SquarePen,
  Search,
  UsersRound,
  X,
  ArrowUp,
  ArrowUpRight,
  ArrowLeft,
  ImagePlus,
  Square,
  Sparkles,
} from "./icons";
import { Markdown } from "./Markdown";
import {
  desktopChannel,
  type DesktopAction,
  type DesktopChange,
  type DesktopRecord,
  type Target,
} from "./desktopRecords";
import {
  buttons,
  clamp,
  gripRaster,
  gripBounds,
  home,
  locate,
  mask,
  normals,
  parseSpot,
  physical,
  safeSpot,
  type Point,
  type Rect,
} from "./edgeMenu";
import {
  desktopMotion,
  paintDesktopMotion,
  type DesktopPose,
  type DesktopMotion,
} from "./desktopLiquid";
import { paintReplyNotice, useReplyNotice } from "./replyNotice";
import "./desktopAdvisor.css";

const channel = new BroadcastChannel(desktopChannel);
function call<T = void>(
  action: DesktopAction,
  onText?: (text: string) => void,
): Promise<T> {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      channel.removeEventListener("message", receive);
    }
    function receive({ data }: MessageEvent) {
      // A new conversation has no thread ID until Studio creates it.
      const progress: DesktopChange["progress"] = data.change?.progress;
      if (action.kind === "send" && progress?.request === action.input.request)
        onText?.(progress.text);
      if (data.id !== id) return;
      cleanup();
      if (data.error) reject(Error(data.error));
      else resolve(data.value);
    }
    const timer = setTimeout(
      () => {
        cleanup();
        reject(
          Error("Studio 응답을 확인하지 못했어요. 내 기록을 확인해 주세요."),
        );
      },
      action.kind === "send" ? 195000 : 10000,
    );
    channel.addEventListener("message", receive);
    channel.postMessage({ id, action });
  });
}
const menuItems = [
  ["capture", "영역 캡처", Scan],
  ["history", "대화 이어가기", MessagesSquare],
  ["memo", "빠른 메모", SquarePen],
  ["search", "내 기록 찾기", Search],
  ["peer", "동료에게 설명", UsersRound],
] as const;
type Mode = (typeof menuItems)[number][0] | "chat" | "read";
const preference = "desktop-advisor-position";
const panelPreference = "desktop-advisor-panel-position";
function loadPanelPosition(): Point | undefined {
  try {
    const p = JSON.parse(localStorage.getItem(panelPreference) ?? "null");
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) return p;
  } catch {
    // Fall back to opening next to the grip.
  }
}
type Drag = {
  start: Point;
  origin: Point;
  time: number;
  moved: boolean;
  free: boolean;
  pointer: number;
  edge: number;
};
const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
function selection(start: Point, end: Point): Rect {
  return [
    Math.min(start.x, end.x),
    Math.min(start.y, end.y),
    Math.max(start.x, end.x),
    Math.max(start.y, end.y),
  ];
}
function targetOf(item?: DesktopRecord): Target | undefined {
  return item && { id: item.id, thread: item.thread, library: item.library };
}
function sameThread(a: DesktopRecord, b?: DesktopRecord) {
  return a.id === b?.id && a.thread === b.thread;
}
function preview(file: File) {
  return createImageBitmap(file).then((bitmap) => {
    try {
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png");
    } finally {
      bitmap.close();
    }
  });
}

export function DesktopAdvisor() {
  const [savedSpot, setSpot] = useState(() =>
    parseSpot(localStorage.getItem(preference)),
  );
  const [blocked, setBlocked] = useState<number[] | null>(null);
  const spot = safeSpot(savedSpot, blocked ?? []);
  const [size, setSize] = useState(() => [innerWidth, innerHeight]);
  const [w, h] = size;
  const [expanded, expand] = useState(false),
    [moving, setMoving] = useState(false);
  const [pose, setPose] = useState<DesktopPose>();
  const physics = useRef<DesktopMotion | null>(null);
  const layers = useRef(new Map<number, HTMLCanvasElement>());
  const lastShape = useRef("");
  const priorInk = useRef<Rect[]>([]);
  const [hover, setHover] = useState(-1);
  const [mode, setMode] = useState<Mode>("chat"),
    [shown, show] = useState(false);
  const [items, setItems] = useState<DesktopRecord[]>([]),
    [record, setRecord] = useState<DesktopRecord>();
  // Keep only thread previews, newest first. The full reply lives in Studio.
  const [unread, setUnread] = useState<DesktopRecord[]>([]);
  const latestUnread = unread[0];
  const hasUnread = !!latestUnread;
  const currentUnread = unread.some((item) => sameThread(item, record));
  const [term, setTerm] = useState(""),
    [memo, setMemo] = useState(""),
    [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [image, setImage] = useState("");
  const [sending, setSending] = useState<{
    question: string;
    text: string;
    image: string;
  }>();
  const follow = useRef(true);
  const pickingFile = useRef(false);
  const resumeChat = useRef(false);
  const [cut, setCut] = useState<Rect>(),
    [capturing, capture] = useState(false);
  const cutStart = useRef<Point | null>(null),
    drag = useRef<Drag | null>(null),
    frame = useRef(0);
  const grip = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLElement>(null),
    list = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [panelPosition, setPanelPosition] = useState(loadPanelPosition);
  const panelDrag = useRef<{ pointer: number; offset: Point } | null>(null);
  const [draggingPanel, setDraggingPanel] = useState(false);
  const edge = pose?.state.edge ?? spot.edge;
  const { x, y } = pose?.state.grip ?? locate(spot, w, h);
  const positions = buttons(edge);
  // Keep the panel and its 4px shadow below the top strip painted by Windows.
  const panelTop = 40;
  const pw = Math.min(398, w - 24),
    ph = Math.min(556, h - panelTop - 12);
  function constrain(px: number, py: number) {
    return {
      x: clamp(px, 12, w - pw - 12),
      y: clamp(py, panelTop, h - ph - 12),
    };
  }
  const { x: left, y: top } = constrain(
    panelPosition?.x ?? (x < w / 2 ? x + 42 : x - pw - 42),
    panelPosition?.y ?? y - ph / 2,
  );
  function startPanelDrag(e: PointerEvent<HTMLElement>) {
    if (
      e.button !== 0 ||
      !e.isPrimary ||
      panelDrag.current ||
      (e.target as Element).closest("button")
    )
      return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    panelDrag.current = {
      pointer: e.pointerId,
      offset: { x: e.clientX - left, y: e.clientY - top },
    };
  }
  function movePanel(e: PointerEvent<HTMLElement>) {
    const run = panelDrag.current;
    if (!run || run.pointer !== e.pointerId) return;
    const next = constrain(e.clientX - run.offset.x, e.clientY - run.offset.y);
    if (next.x === left && next.y === top) return;
    setDraggingPanel(true);
    setPanelPosition(next);
  }
  function endPanelDrag() {
    panelDrag.current = null;
    setDraggingPanel(false);
  }
  useEffect(() => {
    if (draggingPanel) return;
    if (panelPosition)
      localStorage.setItem(panelPreference, JSON.stringify(panelPosition));
    else localStorage.removeItem(panelPreference);
  }, [panelPosition, draggingPanel]);
  const visible = shown && !capturing;
  useLayoutEffect(() => {
    if (
      !visible ||
      !record?.turns ||
      !currentUnread ||
      (mode !== "chat" && mode !== "peer")
    )
      return;
    setUnread((prev) => prev.filter((item) => !sameThread(item, record)));
  }, [visible, mode, record, currentUnread]);
  useEffect(() => {
    const input = upload.current;
    if (!input) return;
    function finishPicking() {
      pickingFile.current = false;
    }
    input.addEventListener("cancel", finishPicking);
    return () => {
      input.removeEventListener("cancel", finishPicking);
      finishPicking();
    };
  }, [visible, mode]);
  const fail = (e: unknown) =>
    setError(String(e instanceof Error ? e.message : e));
  function collapse() {
    expand(false);
    setHover(-1);
  }
  function dismiss() {
    endPanelDrag();
    resumeChat.current = false;
    collapse();
    show(false);
    capture(false);
    cutStart.current = null;
    setCut(undefined);
  }
  function hideChat() {
    endPanelDrag();
    collapse();
    resumeChat.current = true;
    show(false);
  }
  function cancelDrag() {
    cancelAnimationFrame(frame.current);
    drag.current = null;
    physics.current = null;
    setMoving(false);
    setPose(undefined);
  }
  // Check before showing the transparent window, then follow changes even
  // while Studio is hidden. Moving a taskbar need not resize the WebView.
  useEffect(() => {
    let current: number[] | undefined,
      generation = 0;
    function apply(next: number[]) {
      if (current?.join() === next.join()) return;
      current = next;
      cancelDrag();
      collapse();
      setBlocked(next);
    }
    async function refresh() {
      const id = ++generation;
      try {
        const next = await invoke<number[]>("advisor_edges");
        if (id === generation) apply(next);
      } catch {
        // Stay usable as a floating circle if the first lookup fails.
        if (id === generation && !current) apply([0, 1, 2, 3]);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 3000);
    window.addEventListener("focus", refresh);
    window.addEventListener("pointerdown", refresh);
    const stop = listen<number[]>("advisor-reset", ({ payload }) => {
      generation++;
      apply(payload);
      cancelDrag();
      dismiss();
      setSpot(home);
      setPanelPosition(undefined);
    });
    return () => {
      cancelAnimationFrame(frame.current);
      generation++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pointerdown", refresh);
      void stop.then((fn) => fn());
    };
  }, []);
  useLayoutEffect(() => {
    if (!blocked || blocked.length === 4) return;
    if (spot !== savedSpot) setSpot(spot);
    localStorage.setItem(preference, JSON.stringify(spot));
  }, [blocked, savedSpot, spot]);
  useEffect(() => {
    function close() {
      cancelDrag();
      dismiss();
    }
    function resize() {
      endPanelDrag();
      cancelDrag();
      setSize([innerWidth, innerHeight]);
    }
    function blur() {
      if (pickingFile.current) return;
      endPanelDrag();
      collapse();
      if (drag.current) cancelDrag();
      if (visible && (mode === "chat" || mode === "peer")) hideChat();
      if (!cutStart.current) capture(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.isComposing) {
        if (capturing) {
          capture(false);
          setCut(undefined);
          cutStart.current = null;
        } else close();
      }
    }
    const stop = listen("advisor-dismiss", close);
    window.addEventListener("resize", resize);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", escape);
    return () => {
      void stop.then((fn) => fn());
      window.removeEventListener("resize", resize);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", escape);
    };
  }, [capturing, visible, mode]);

  const replyNotice = useReplyNotice(hasUnread, edge, x, y);
  const notice = !pose && !capturing ? replyNotice : undefined;
  const g = notice?.box ?? gripBounds(x, y, edge, w, h);
  if (edge >= 0 && pose?.state.mode === "settle") {
    const depth = 6 + 48 * Math.max(0, 1 - pose.state.clock / 0.19);
    if (edge === 0) g[2] = depth;
    if (edge === 1) g[0] = w - depth;
    if (edge === 2) g[3] = depth;
    if (edge === 3) g[1] = h - depth;
  }
  const folded = !capturing && !moving && !expanded && !pose && edge >= 0;
  const ratio = devicePixelRatio;
  const surface = useRef<HTMLCanvasElement>(null);
  const raster = useMemo(
    () => (capturing || pose || notice ? null : gripRaster(x, y, edge, ratio)),
    [x, y, edge, ratio, pose, capturing, notice],
  );
  useLayoutEffect(() => {
    const ctx = surface.current?.getContext("2d");
    if (!raster || !ctx) return;
    const { data, width, height } = raster;
    ctx.putImageData(new ImageData(data, width, height), 0, 0);
  }, [raster]);
  const rects: Rect[] =
    capturing || moving || draggingPanel
      ? [[0, 0, w, h]]
      : folded || (notice && !expanded)
        ? []
        : [expanded ? mask(x, y, edge, true) : g];
  if (visible) rects.push([left - 4, top - 4, left + pw + 4, top + ph + 4]);
  if (expanded && hover >= 0) {
    const { dx, dy } = positions[hover],
      cx = x + dx,
      cy = y + dy;
    if (edge >= 2) rects.push([cx - 85, cy - 74, cx + 85, cy + 74]);
    else
      rects.push(
        cx > w / 2
          ? [cx - 164, cy - 22, cx, cy + 22]
          : [cx, cy - 22, cx + 164, cy + 22],
      );
  }
  const signature = JSON.stringify([
    ...(folded && raster ? raster.strips : []),
    ...rects.map((r) => physical(r, ratio)),
  ]);
  const ready = blocked !== null;
  useLayoutEffect(() => {
    if (!ready) return;
    const regions: Rect[] = JSON.parse(signature);
    const ink = (
      pose
        ? paintDesktopMotion(pose, layers.current, ratio, moving)
        : notice && surface.current
          ? paintReplyNotice(surface.current, notice, ratio)
          : []
    ).map((r) => physical(r, ratio));
    // Windows can apply its clip a frame ahead of WebView composition.
    // Leave room for the last image too, especially during a fast throw.
    if (pose && !moving) regions.push(...ink, ...priorInk.current);
    if (notice && !expanded && !draggingPanel) {
      // A keyboard toggle can move the notice to another edge in one frame.
      // Don't keep a click target behind at the old location.
      const [l, t, r, b] = physical(notice.box, ratio);
      regions.push(
        ...ink,
        ...priorInk.current.filter(
          ([x1, y1, x2, y2]) => x1 < r && y1 < b && x2 > l && y2 > t,
        ),
      );
    }
    priorInk.current = ink;
    const key = JSON.stringify(regions);
    if (lastShape.current === key) return;
    lastShape.current = key;
    void invoke("advisor_shape", { rects: regions }).catch((e) => {
      if (lastShape.current === key) lastShape.current = "";
      fail(e);
    });
  }, [signature, ready, pose, moving, ratio, notice, expanded, draggingPanel]);
  useEffect(() => {
    if (!visible && !capturing) return;
    void invoke("advisor_focus")
      .then(() =>
        panel.current
          ?.querySelector<HTMLInputElement>("textarea,input[type=search]")
          ?.focus(),
      )
      .catch(fail);
  }, [visible, capturing, mode]);
  useLayoutEffect(() => {
    follow.current = true;
  }, [visible, mode]);
  useLayoutEffect(() => {
    if (follow.current && list.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [record, sending, visible, image, draft]);
  const finding = mode === "history" || mode === "search";
  const recordId = record?.id,
    thread = record?.thread;
  const waiting = !!record?.pending || (!!thread && !record?.turns);
  useEffect(() => {
    if (!visible || busy || (!finding && (!recordId || !thread))) return;
    // Read the selected thread again on entry and at both ends of a turn.
    // A late response must never change the newly selected conversation.
    let generation = 0;
    let latest: DesktopChange["progress"];
    async function refresh() {
      const token = ++generation;
      try {
        if (finding) {
          const rows = await call<DesktopRecord[]>({
            kind: "find",
            chats: mode === "history",
            term,
          });
          if (generation === token) setItems(rows);
        } else if (recordId && thread) {
          const result = await call<DesktopRecord | undefined>({
            kind: "read",
            target: { id: recordId, thread },
          });
          if (generation !== token) return;
          if (!result) throw Error("이 기록을 찾지 못했어요.");
          if (latest && latest.request === result.pending?.request)
            result.pending = latest;
          setRecord(result);
        }
      } catch (e) {
        if (generation === token) fail(e);
      }
    }
    function receive({ data }: MessageEvent<{ change?: DesktopChange }>) {
      const change = data.change;
      if (
        !change ||
        (!finding && (recordId !== change.id || thread !== change.thread))
      )
        return;
      if (change.progress) {
        if (finding) return;
        const progress = change.progress;
        latest = progress;
        setRecord((current) =>
          current?.pending?.request === progress.request
            ? { ...current, pending: progress }
            : current,
        );
      } else {
        latest = undefined;
        void refresh();
      }
    }
    channel.addEventListener("message", receive);
    const timer = setTimeout(refresh, finding && term ? 100 : 0);
    return () => {
      generation++;
      clearTimeout(timer);
      channel.removeEventListener("message", receive);
    };
  }, [visible, busy, finding, mode, term, recordId, thread]);

  function openMenu() {
    if (!drag.current && !capturing && !shown && !pose) expand(true);
  }
  function animate(now: number) {
    const run = physics.current;
    if (!run) return;
    const next = run.step(now);
    if (next.state.mode === "idle") {
      setSpot(run.spot());
      physics.current = null;
      setPose(undefined);
      // WebView2 can keep a stale :hover when the window region shrinks
      // under the pointer. Only a new enter or move should open the menu.
      return;
    }
    setPose(next);
    frame.current = requestAnimationFrame(animate);
  }
  function beginDrag(d: Drag) {
    d.moved = true;
    collapse();
    show(false);
    setMoving(true);
    const run = (physics.current ??= desktopMotion(
      w,
      h,
      { ...d.origin, edge: d.edge },
      blocked ?? [],
    ));
    d.origin = run.press(d.time);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(animate);
  }
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const d: Drag = {
      start: point(e),
      origin: { x, y },
      moved: false,
      pointer: e.pointerId,
      free: edge < 0,
      edge,
      time: e.timeStamp,
    };
    drag.current = d;
    // Catch a travelling or merging drop immediately, even before the
    // pointer travels far enough to distinguish a drag from a click.
    if (physics.current) beginDrag(d);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (
      !d.moved &&
      Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 4
    )
      return;
    if (!d.moved) beginDrag(d);
    const run = physics.current!;
    const [nx, ny] = normals[d.edge] ?? [0, 0];
    const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
    // Pointer-up can be the only sample after a fast flick. Identical
    // coordinates do not reset the stationary time in the velocity fit.
    for (const sample of [...samples, e.nativeEvent]) {
      const dx = sample.clientX - d.start.x,
        dy = sample.clientY - d.start.y;
      if (!d.free && dx * nx + dy * ny >= 68) d.free = true;
      const p =
        d.free && d.edge >= 0
          ? { x: sample.clientX, y: sample.clientY }
          : { x: d.origin.x + dx, y: d.origin.y + dy };
      run.move(p, sample.timeStamp);
    }
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    move(e);
    drag.current = null;
    setMoving(false);
    if (!d.moved) {
      if (e.pointerType === "touch" && !expanded) openMenu();
      else activate("chat");
      return;
    }
    const run = physics.current!;
    const next = run.release(e.timeStamp);
    setPose(next);
    setSpot(run.spot());
  }

  function activate(next: Mode) {
    collapse();
    if (next === "chat" && shown) {
      dismiss();
      return;
    }
    if (
      latestUnread &&
      !busy &&
      !shown &&
      (next === "chat" || (next === "peer" && latestUnread.peer)) &&
      (sameThread(latestUnread, record) || (!draft && !image))
    ) {
      resumeChat.current = false;
      if (!sameThread(latestUnread, record)) void read(latestUnread);
      show(true);
      return;
    }
    if (resumeChat.current && (next === "chat" || next === mode)) {
      resumeChat.current = false;
      show(true);
      return;
    }
    resumeChat.current = false;
    if (busy) {
      show(true);
      return;
    }
    setError("");
    setTerm("");
    setItems([]);
    if (next === "capture") {
      if (mode !== "chat") {
        setRecord(undefined);
        setDraft("");
        setMode("chat");
      }
      capture(true);
      return;
    }
    if (next !== mode || next === "chat" || next === "peer") {
      if ((!draft && !image) || next !== mode) {
        setDraft("");
        setImage("");
        setRecord(undefined);
      }
    }
    setMode(next);
    show(true);
  }
  async function finishCut(e: PointerEvent<HTMLDivElement>) {
    if (!cutStart.current) return;
    const area = selection(cutStart.current, point(e));
    cutStart.current = null;
    if (area[2] - area[0] < 4 || area[3] - area[1] < 4) {
      setCut(undefined);
      return;
    }
    const rect = physical(area, devicePixelRatio);
    rect[2] = Math.min(rect[2], Math.round(w * devicePixelRatio));
    rect[3] = Math.min(rect[3], Math.round(h * devicePixelRatio));
    try {
      setImage(await invoke<string>("advisor_capture", { rect }));
      setError("");
    } catch (e) {
      fail(e);
    } finally {
      setCut(undefined);
      capture(false);
      show(true);
    }
  }
  async function read(item: DesktopRecord) {
    try {
      const result = item.thread
        ? item
        : await call<DesktopRecord>({
            kind: "read",
            target: targetOf(item)!,
          });
      if (!result) throw Error("이 기록을 찾지 못했어요.");
      follow.current = true;
      setRecord(result);
      setDraft("");
      setImage("");
      setError("");
      setMode(result.thread ? (result.peer ? "peer" : "chat") : "read");
    } catch (e) {
      fail(e);
    }
  }
  async function send() {
    if (busy || waiting) return;
    const note = mode === "memo",
      request = crypto.randomUUID();
    const question =
      draft.trim() || (image ? "첨부한 화면을 설명해 주세요." : "");
    if (note ? !memo.trim() : !question) return;
    setError("");
    setBusy(request);
    if (!note) {
      follow.current = true;
      setSending({ question, text: "", image });
      setDraft("");
      setImage("");
      panel.current?.querySelector("textarea")?.focus();
    }
    function restoreInput() {
      if (note) return;
      setDraft((current) => current || draft);
      setImage(image);
    }
    try {
      const result = await call<DesktopRecord>(
        note
          ? { kind: "memo", text: memo }
          : {
              kind: "send",
              input: {
                request,
                question,
                peer: mode === "peer",
                target: targetOf(record),
                image: image.split(",")[1],
              },
            },
        (text) => setSending((current) => current && { ...current, text }),
      );
      setRecord(result);
      if (note) {
        setMemo("");
        setMode("read");
      } else {
        const reply = result.turns?.find((turn) => turn.id === request);
        if (reply?.error) restoreInput();
        else if (reply?.answer?.trim() && !list.current) {
          // The panel may have closed or reopened since the request began.
          setUnread((prev) => [
            { ...result, turns: undefined },
            ...prev.filter((item) => !sameThread(item, result)),
          ]);
        }
      }
    } catch (e) {
      restoreInput();
      fail(e);
    } finally {
      setSending(undefined);
      setBusy("");
    }
  }
  function attach(dt: DataTransfer, drop = false) {
    if (busy) return;
    const file = dt.files[0];
    if (!drop && !file) return;
    const text = dt.getData("text/plain") || dt.getData("text/uri-list");
    if (mode !== "chat" || !shown) {
      setMode("chat");
      setRecord(undefined);
      setImage("");
      setDraft("");
    }
    collapse();
    show(true);
    setError("");
    if (file) {
      if (
        !/^image\/(png|jpeg|webp|gif)$/.test(file.type) ||
        file.size > 16 * 1024 * 1024
      ) {
        fail("16MB 이하의 이미지 파일을 선택해 주세요.");
        return;
      }
      void preview(file).then(setImage).catch(fail);
    } else if (text) setDraft((old) => old + text);
  }
  const title =
    mode === "chat"
      ? "Advisor"
      : mode === "read"
        ? "기록"
        : menuItems.find(([key]) => key === mode)?.[1];
  const note = mode === "memo";
  const body = note ? memo : draft;
  const turns = record?.turns ?? [];
  const pending = sending
    ? { request: busy, text: sending.text }
    : record?.pending;
  const chat = sending
    ? [
        ...turns,
        {
          id: busy,
          question: sending.question,
          answer: undefined,
          error: undefined,
        },
      ]
    : turns;
  return (
    <div
      className="da"
      data-motion={pose?.state.mode ?? "idle"}
      data-edge={edge}
      onContextMenu={(e) => {
        if (!(e.target as Element).closest("textarea,input"))
          e.preventDefault();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        e.preventDefault();
        attach(e.dataTransfer, true);
      }}
      onMouseLeave={() => {
        if (!drag.current) collapse();
      }}
      onPointerDown={(e) => {
        if (expanded && e.target === e.currentTarget) collapse();
        if (
          visible &&
          (mode === "chat" || mode === "peer") &&
          e.target === e.currentTarget
        )
          hideChat();
      }}
      onMouseMove={(e) => {
        if (drag.current || shown || capturing) return;
        // A desktop selection can cross the grip with the mouse held down.
        // Only a drag that started on the grip belongs to Advisor.
        if (e.buttons) {
          if (expanded) collapse();
          return;
        }
        if (
          !expanded &&
          e.clientX >= g[0] &&
          e.clientX <= g[2] &&
          e.clientY >= g[1] &&
          e.clientY <= g[3]
        )
          openMenu();
        if (expanded && Math.hypot(e.clientX - x, e.clientY - y) > 131)
          collapse();
      }}
    >
      {!capturing && (
        <>
          {pose?.tiles.map(({ side, box: [l, t, r, b] }) => (
            <canvas
              key={side}
              ref={(c) => {
                if (c) layers.current.set(side, c);
                else layers.current.delete(side);
              }}
              className={
                side >= 0
                  ? "da-wave"
                  : edge < 0
                    ? "da-shape da-ball"
                    : "da-shape"
              }
              aria-hidden="true"
              style={{ left: l, top: t, width: r - l, height: b - t }}
            />
          ))}
          {notice && (
            <canvas
              className="da-shape da-notice"
              ref={surface}
              aria-hidden="true"
              style={{
                left: g[0],
                top: g[1],
                width: g[2] - g[0],
                height: g[3] - g[1],
              }}
            />
          )}
          {raster && (
            <canvas
              ref={surface}
              className={edge < 0 ? "da-shape da-ball" : "da-shape"}
              aria-hidden="true"
              width={raster.width}
              height={raster.height}
              style={{
                left: raster.left / ratio,
                top: raster.top / ratio,
                width: raster.width / ratio,
                height: raster.height / ratio,
              }}
            />
          )}
          <button
            ref={grip}
            className="da-grip"
            data-unread={
              hasUnread && !pose ? (edge < 0 ? "pill" : "edge") : undefined
            }
            aria-label={
              hasUnread && !visible ? "Advisor 새 답변 보기" : "Advisor 새 질문"
            }
            aria-expanded={expanded}
            style={{
              left: g[0],
              top: g[1],
              width: g[2] - g[0],
              height: g[3] - g[1],
            }}
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch" && !e.buttons) openMenu();
            }}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={() => {
              if (drag.current) cancelDrag();
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                openMenu();
                requestAnimationFrame(() =>
                  document.querySelector<HTMLButtonElement>(".da-orb")?.focus(),
                );
              }
              if (e.key === " ") {
                e.preventDefault();
                if (!e.repeat) {
                  cancelDrag();
                  setSpot(edge < 0 ? home : { x: 0.66, y: 0.5, edge: -1 });
                  collapse();
                }
              }
            }}
            onClick={(e) => {
              if (!e.detail) activate("chat");
            }}
          />
          <div
            className={"da-fan" + (expanded ? " open" : "")}
            hidden={moving || !!pose}
            style={{ left: x, top: y }}
          >
            {menuItems.map(([id, label, Icon], i) => {
              const { dx, dy, lag } = positions[i];
              const dir =
                edge === 2
                  ? "down"
                  : edge === 3
                    ? "up"
                    : x + dx > w / 2
                      ? "left"
                      : "right";
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  className="da-orb"
                  data-unread={
                    id === "history" && hasUnread ? "dot" : undefined
                  }
                  style={
                    {
                      "--dx": dx + "px",
                      "--dy": dy + "px",
                      "--lag": lag + "ms",
                    } as CSSProperties
                  }
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(-1)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(-1)}
                  onClick={() => activate(id)}
                >
                  <Icon />
                  {hover === i && <span className={dir}>{label}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
      {capturing && (
        <div
          className="da-cut"
          onPointerDown={(e) => {
            if (e.button !== 0) {
              dismiss();
              return;
            }
            cutStart.current = point(e);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (cutStart.current) setCut(selection(cutStart.current, point(e)));
          }}
          onPointerUp={finishCut}
          onPointerCancel={dismiss}
        >
          {cut ? (
            <div
              style={{
                left: cut[0],
                top: cut[1],
                width: cut[2] - cut[0],
                height: cut[3] - cut[1],
              }}
            />
          ) : (
            <strong>캡처할 영역을 드래그하세요 · Esc 취소</strong>
          )}
        </div>
      )}
      {visible && (
        <aside
          className="da-panel"
          ref={panel}
          style={{ top, left, width: pw, height: ph }}
          aria-label={title}
        >
          <header
            onPointerDown={startPanelDrag}
            onPointerMove={movePanel}
            onPointerUp={(e) => {
              if (panelDrag.current?.pointer !== e.pointerId) return;
              movePanel(e);
              endPanelDrag();
            }}
            onPointerCancel={endPanelDrag}
            onLostPointerCapture={endPanelDrag}
          >
            {record && !busy ? (
              <button
                aria-label="목록으로"
                onClick={() => activate(record.thread ? "history" : "search")}
              >
                <ArrowLeft />
              </button>
            ) : (
              <Sparkles />
            )}
            <strong>{title}</strong>
            <span className="da-panel-handle" aria-hidden="true" />
            <button
              className="da-studio"
              onClick={() =>
                void call({ kind: "open", target: targetOf(record) })
                  .then(dismiss)
                  .catch(fail)
              }
            >
              Studio 열기 <ArrowUpRight />
            </button>
            <button aria-label="닫기" onClick={dismiss}>
              <X />
            </button>
          </header>
          {finding ? (
            <>
              <input
                type="search"
                value={term}
                placeholder={
                  mode === "history" ? "대화 검색" : "노트와 대화 검색"
                }
                aria-label="기록 검색"
                onChange={(e) => setTerm(e.target.value)}
              />
              <div className="da-scroll">
                {items.length === 0 && <p>표시할 기록이 없어요.</p>}
                {items.map((item) => (
                  <button
                    className="da-row"
                    key={JSON.stringify(targetOf(item))}
                    onClick={() => void read(item)}
                  >
                    <small>
                      {unread.some((entry) => sameThread(entry, item)) && (
                        <strong className="da-unread-label">새 답변</strong>
                      )}
                      {item.thread
                        ? item.peer
                          ? "동료"
                          : "Advisor"
                        : item.library
                          ? "학습 노트"
                          : "내 원고"}
                    </small>
                    <b>{item.title}</b>
                    <span>{item.text}</span>
                  </button>
                ))}
              </div>
            </>
          ) : mode === "read" ? (
            <>
              <div className="da-scroll">
                <h2>{record?.title}</h2>
                <Markdown body={record?.text ?? ""} />
              </div>
              <footer>
                <button
                  onClick={() => {
                    const text = record?.text ?? "";
                    activate("chat");
                    setDraft(
                      text
                        .split("\n")
                        .map((l) => "> " + l)
                        .join("\n") + "\n\n",
                    );
                  }}
                >
                  이 기록으로 질문
                </button>
              </footer>
            </>
          ) : (
            <>
              {!note && (
                <div
                  className="da-scroll"
                  ref={list}
                  role="log"
                  aria-label="대화"
                  onScroll={({ currentTarget: el }) => {
                    follow.current =
                      el.scrollHeight - el.clientHeight - el.scrollTop < 32;
                  }}
                >
                  {!record && !busy && (
                    <div className="da-welcome">
                      <Sparkles />
                      <h2>
                        {mode === "peer"
                          ? "어떻게 이해했나요?"
                          : "무엇이 궁금한가요?"}
                      </h2>
                      <p>
                        {mode === "peer"
                          ? "동료에게 설명하며 생각을 점검해 보세요."
                          : "텍스트나 이미지를 붙여 넣거나 화면을 캡처해 보세요."}
                      </p>
                    </div>
                  )}
                  {record?.thread && !record.turns && (
                    <p role="status">대화를 불러오고 있어요…</p>
                  )}
                  {chat.map((t) => (
                    <div className="da-turn" key={t.id}>
                      {t.question && (
                        <div className="da-question">
                          {t.id === busy && sending?.image && (
                            <img src={sending.image} alt="보낸 이미지" />
                          )}
                          {t.question}
                        </div>
                      )}
                      <div className="da-speaker">
                        {mode === "peer" ? <UsersRound /> : <Sparkles />}
                        {mode === "peer" ? "동료" : "Advisor"}
                      </div>
                      {pending?.request === t.id ? (
                        pending.text ? (
                          <div className="da-partial">{pending.text}</div>
                        ) : (
                          <p className="da-typing" role="status">
                            <span aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                            답변을 기다리고 있어요
                          </p>
                        )
                      ) : t.answer ? (
                        <Markdown
                          body={t.answer}
                          source={(url) =>
                            void call({ kind: "source", url }).catch(fail)
                          }
                        />
                      ) : (
                        <p role="alert">{t.error || "아직 답변이 없어요."}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {image && (
                <div className="da-image">
                  <img src={image} alt="보낼 이미지" />
                  <span>전송 전 미리보기</span>
                  <button
                    disabled={!!busy}
                    aria-label="첨부 해제"
                    onClick={() => setImage("")}
                  >
                    <X />
                  </button>
                </div>
              )}
              <textarea
                aria-label={note ? "메모" : "질문"}
                className={note ? "da-memo" : "da-compose"}
                rows={note ? undefined : 1}
                readOnly={note && !!busy}
                placeholder={
                  note
                    ? "지금 떠오른 생각을 적어 두세요."
                    : mode === "peer"
                      ? "내가 이해한 내용"
                      : "질문 입력"
                }
                value={body}
                onChange={(e) => (note ? setMemo : setDraft)(e.target.value)}
                onPaste={(e) => {
                  if (mode === "chat" && e.clipboardData.files.length) {
                    e.preventDefault();
                    attach(e.clipboardData);
                  }
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229 &&
                    (!note || e.ctrlKey || e.metaKey)
                  ) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <footer>
                {mode === "chat" && (
                  <>
                    <button disabled={!!busy} onClick={() => capture(true)}>
                      <Scan />
                      캡처
                    </button>
                    <button
                      disabled={!!busy}
                      aria-label="이미지 첨부"
                      onClick={() => {
                        pickingFile.current = true;
                        upload.current?.click();
                      }}
                    >
                      <ImagePlus />
                    </button>
                    <input
                      hidden
                      type="file"
                      ref={upload}
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => {
                        pickingFile.current = false;
                        const file = e.target.files?.[0];
                        if (file) {
                          const dt = new DataTransfer();
                          dt.items.add(file);
                          attach(dt);
                        }
                        e.target.value = "";
                      }}
                    />
                  </>
                )}
                {note && <small>내 원고에 저장</small>}
                {busy && !note ? (
                  <button
                    className="da-primary"
                    onClick={() =>
                      void call({ kind: "stop", request: busy }).catch(fail)
                    }
                  >
                    <Square />
                    중지
                  </button>
                ) : (
                  <button
                    className="da-primary"
                    disabled={!!busy || waiting || (!body.trim() && !image)}
                    onClick={() => void send()}
                  >
                    {note ? "저장" : mode === "peer" ? "설명하기" : "보내기"}
                    <ArrowUp />
                  </button>
                )}
              </footer>
            </>
          )}
          {error && (
            <p className="da-error" role="alert">
              {error}
            </p>
          )}
        </aside>
      )}
    </div>
  );
}
