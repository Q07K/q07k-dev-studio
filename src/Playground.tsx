import { useRef, useState, type CSSProperties } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { ArrowUp, FileText, Moon, Plus, RotateCcw, Sun } from "./icons";
import * as icons from "./icons";
import { NoteMenu } from "./NoteMenu";
import { Home } from "./Workspace";
import { empty } from "./model";
import { Button, Hint, SaveStatus, StudioBrand } from "./ui";
import { Markdown } from "./Markdown";
import { liveMarkdown } from "./liveMarkdown";
import "./liveMarkdown.css";
import "./playground.css";

const note = [
  "# 장바구니 가격은 언제 바뀔까?",
  "오전 10시에 상품 가격을 12,000원에서 9,900원으로 내렸다. 그런데 장바구니에는 여전히 이전 가격이 보였다.",
  "## 두 화면의 가격이 다른 이유",
  "상품 페이지와 장바구니가 각각 언제 가격을 읽어 오는지 살펴봤다.",
  "### 장바구니에 담은 시점",
  "상품 페이지는 매번 가격을 조회하지만, 장바구니는 상품을 담을 때 저장한 값을 먼저 보여준다.",
  "#### 할인 전후 비교",
  "- 오전 9시 50분에 담은 상품은 12,000원",
  "- 오전 10시 10분에 담은 상품은 9,900원",
  "> 가격이 바뀌면 결제 전에 알려야 한다.",
  "```ts",
  "const changed = cart.price !== product.price",
  "```",
  "| 화면 | 가격을 읽는 시점 |",
  "| --- | --- |",
  "| 상품 | 조회할 때 |",
  "| 장바구니 | 담을 때 |",
].join("\n");

type Theme = "light" | "dark";
type Values = Record<string, string>;
type Field = [string, string, number?, number?, number?];
const colors: Field[] = [
  ["panel", "바깥 바탕"],
  ["bg", "원고"],
  ["hover", "보조 배경"],
  ["line", "경계선"],
  ["ink", "본문"],
  ["sub", "보조 글자"],
  ["accent", "슬레이트"],
  ["selection-bg", "선택 배경"],
  ["selection-fg", "선택 글자"],
  ["action-primary-fg", "버튼 글자"],
  ["action-hover", "버튼 위에 마우스"],
  ["action-pressed", "버튼 누름"],
  ["field-hover", "입력창 테두리"],
  ["focus-ring", "키보드 초점"],
  ["success", "성공"],
  ["warning", "경고"],
  ["error", "오류"],
  ["error-bg", "오류 배경"],
];
const groups: Record<string, Field[]> = {
  색상: colors,
  글자: [
    ["ui-size", "메뉴", 12, 18],
    ["ui-line", "메뉴 줄 높이", 16, 28, 4],
    ["ui-weight", "메뉴 굵기", 400, 700, 25],
    ["body-size", "본문", 14, 20],
    ["body-line", "본문 줄 높이", 20, 36, 4],
    ["body-weight", "본문 굵기", 350, 550, 25],
    ["tracking", "본문·메뉴 자간", -0.04, 0.01, 0.005],
    ["heading-tracking", "제목 자간", -0.04, 0.01, 0.005],
    ["quote-size", "인용문", 16, 24],
    ["quote-line", "인용문 줄 높이", 24, 40, 4],
  ],
  제목: [1, 2, 3, 4].flatMap((n): Field[] => [
    ["h" + n + "-size", "H" + n + " 크기", 14, 36, 2],
    ["h" + n + "-line", "H" + n + " 줄 높이", 20, 48, 4],
    ["h" + n + "-weight", "H" + n + " 굵기", 400, 850, 25],
    ["h" + n + "-before", "H" + n + " 위", 0, 48, 4],
    ["h" + n + "-after", "H" + n + " 아래", 0, 24, 4],
  ]),
  "간격과 형태": [
    ["paragraph-gap", "문단 간격", 0, 24, 4],
    ["list-gap", "목록 간격", 0, 16, 4],
    ["quote-gap", "인용문 간격", 0, 32, 4],
    ["panel-gap", "패널 사이", 4, 20, 4],
    ["control-height", "버튼·메뉴 높이", 36, 52, 4],
    ["control-small", "작은 버튼", 28, 40, 4],
    ["radius-control", "버튼 모서리", 0, 18, 2],
    ["radius-panel", "패널 모서리", 0, 24, 2],
  ],
  아이콘: [
    ["icon-size", "아이콘", 14, 22, 2],
    ["icon-stroke", "아이콘 선", 1, 2.5, 0.25],
  ],
};

// Read live CSS defaults, including the inactive theme, without copying a palette.
function defaults(theme: Theme): Values {
  const probe = document.createElement("span");
  probe.style.colorScheme = theme;
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const result: Values = {};
  for (const [key, , min] of Object.values(groups).flat()) {
    const prop = "--" + key;
    if (min === undefined) {
      probe.style.color = "var(" + prop + ")";
      result[prop] =
        "#" +
        Array.from(style.color.matchAll(/\d+/g), (m) =>
          Number(m[0]).toString(16).padStart(2, "0"),
        ).join("");
    } else result[prop] = style.getPropertyValue(prop).trim();
  }
  probe.remove();
  return result;
}
const base = { light: defaults("light"), dark: defaults("dark") };
const scenes = ["원고", "홈", "Advisor", "구성 요소", "아이콘"] as const;
type Scene = (typeof scenes)[number];

const actionLabels: Partial<Record<keyof typeof icons, string>> = {
  Scan: "영역 캡처",
  MessagesSquare: "대화 이어가기",
  UsersRound: "동료에게 설명",
  SquarePen: "빠른 메모",
  Search: "검색",
  DraftFeedbackIcon: "원고 피드백",
  StudyKeywordIcon: "학습 키워드",
  SelfReviewIcon: "혼자 복습",
  ReturnToAnswerIcon: "출발한 답변으로 돌아가기",
  ExploreNoteIcon: "별도 노트로 탐구",
  PassageMemoIcon: "구절 메모",
  StudyHistoryIcon: "탐구 기록",
  LearningFlowIcon: "학습 흐름",
};
const iconNames = Object.keys(icons).sort() as (keyof typeof icons)[];

function IconCatalog() {
  return (
    <div className="samplePage iconCatalog">
      {["Studio 동작", "범용 아이콘"].map((title, index) => (
        <section key={title}>
          <h2>{title}</h2>
          <ul>
            {iconNames
              .filter((name) => Boolean(actionLabels[name]) === (index === 0))
              .map((name) => {
                const Icon = icons[name];
                return (
                  <li key={name}>
                    <Icon aria-hidden="true" />
                    <span>{actionLabels[name] ?? name}</span>
                    {actionLabels[name] && <small>{Icon.displayName}</small>}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
const draft = {
  title: "장바구니 가격은 언제 바뀔까?",
  body: note,
  id: "sample",
  refs: [],
  time: Date.now(),
};
const journal = empty();
const setup = {
  syntaxHighlighting: false,
  lineNumbers: false,
  highlightActiveLine: false,
  foldGutter: false,
  autocompletion: false,
  highlightActiveLineGutter: false,
};

function Controls() {
  const [status, setStatus] = useState("저장됨");
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState("내 원고");
  return (
    <div className="sampleControls">
      <h2>
        버튼과 입력창{" "}
        <Hint text="이 화면에서 색상과 상태를 확인할 수 있어요." />
      </h2>
      <div className="actions">
        <Button variant="primary" onClick={() => setStatus("저장됨")}>
          저장
        </Button>
        <Button variant="outline" onClick={() => setStatus("저장 중")}>
          저장 중
        </Button>
        <Button variant="muted" onClick={() => setStatus("저장 실패")}>
          오류 보기
        </Button>
        <Button disabled>비활성</Button>
        <Button variant="outline" onClick={() => dialog.current?.showModal()}>
          대화상자
        </Button>
      </div>
      <input className="field" aria-label="원고 제목" placeholder="원고 제목" />
      <select className="field" aria-label="공개 범위">
        <option>비공개</option>
        <option>공개</option>
      </select>
      <input
        className="field"
        aria-label="읽기 전용 예시"
        disabled
        value="수정할 수 없는 항목"
      />
      <div className="actions">
        <SaveStatus status={status} />
        <SaveStatus status="다음 저장 전 확인" warning />
      </div>
      {status === "저장 실패" && (
        <div className="notice red" role="alert">
          원고를 저장하지 못했어요.
          <Button variant="outline" onClick={() => setStatus("저장됨")}>
            재시도
          </Button>
        </div>
      )}
      <div className="rail">
        {["새 글 쓰기", "내 원고"].map((name) => (
          <button
            key={name}
            className={
              selected === name
                ? "selected"
                : name === "새 글 쓰기"
                  ? "compose"
                  : ""
            }
            onClick={() => setSelected(name)}
          >
            {name === "새 글 쓰기" ? <Plus /> : <FileText />}
            {name}
          </button>
        ))}
      </div>
      <dialog className="deleteDialog" ref={dialog} aria-label="노트 삭제 예시">
        <h2>노트를 삭제할까요?</h2>
        <p>예시 노트는 실제로 삭제되지 않아요.</p>
        <form method="dialog" className="actions">
          <Button>취소</Button>
          <Button variant="primary">삭제</Button>
        </form>
      </dialog>
    </div>
  );
}

function Advisor() {
  const [question, setQuestion] = useState("가격을 언제 다시 읽어야 할까?");
  const [value, setValue] = useState("");
  return (
    <aside className="studySide chat">
      <header className="panelHeader">
        <NoteMenu label="예시 질문 선택" trigger="Advisor">
          {[
            "가격을 언제 다시 읽어야 할까?",
            "결제 전에는 무엇을 확인할까?",
          ].map((q) => (
            <Button size="sm" key={q} onClick={() => setQuestion(q)}>
              {q}
            </Button>
          ))}
        </NoteMenu>
      </header>
      <div className="studyScroll">
        <div>
          <div className="bubble">{question}</div>
          <Markdown
            body={
              "먼저 **가격이 정확해야 하는 시점**을 정해 보세요.\n\n결제 직전이라면 저장한 가격과 최신 가격을 비교하고, 금액이 달라졌을 때 알려줄 수 있어요."
            }
          />
        </div>
      </div>
      <form
        className="composeAI"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) {
            setQuestion(value);
            setValue("");
          }
        }}
      >
        <textarea
          placeholder="예시 질문"
          aria-label="예시 질문"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="composeTools">
          <Button
            type="submit"
            size="icon"
            variant="primary"
            aria-label="예시 말풍선 변경"
            disabled={!value.trim()}
          >
            <ArrowUp />
          </Button>
        </div>
      </form>
    </aside>
  );
}

export function Playground() {
  const [theme, setTheme] = useState<Theme>(
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  const [scene, setScene] = useState<Scene>("원고");
  const [group, setGroup] = useState("색상");
  const [original, setOriginal] = useState(false);
  const [values, setValues] = useState<Values>({});
  const [body, setBody] = useState(note);
  const [rendered, setRendered] = useState(false);
  const [aside, setAside] = useState(true);
  const [homeHint, setHomeHint] = useState("");
  const style: Values = {};
  const changed = Object.keys(values).length;
  function keyFor(key: string, min?: number) {
    return (min === undefined ? theme : "") + "--" + key;
  }
  for (const [key, , min] of Object.values(groups).flat()) {
    const value = values[keyFor(key, min)];
    if (value && !original) style["--" + key] = value;
  }
  function edit(key: string, value: string, initial: string) {
    const next = { ...values };
    if (value === initial) delete next[key];
    else next[key] = value;
    setValues(next);
    setOriginal(false);
  }
  return (
    <div className="playground">
      <header>
        <StudioBrand />
        <strong>Playground</strong>
        <div className="actions">
          <Button
            size="sm"
            variant={original ? "muted" : "ghost"}
            aria-pressed={original}
            onClick={() => setOriginal(true)}
          >
            적용 기준
          </Button>
          <Button
            size="sm"
            variant={!original ? "muted" : "ghost"}
            aria-pressed={!original}
            onClick={() => setOriginal(false)}
          >
            조절값 · {changed}
          </Button>
          <Button
            size="sm"
            aria-label="테마 전환"
            aria-pressed={theme === "dark"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Moon /> : <Sun />}
            {theme === "dark" ? "어두운 화면" : "밝은 화면"}
          </Button>
        </div>
      </header>
      <section className="tokenPanel" aria-label="디자인 토큰">
        <div className="actions">
          <select
            aria-label="토큰 종류"
            className="field"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            {Object.keys(groups).map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!changed}
            onClick={() => {
              setValues({});
              setOriginal(false);
            }}
          >
            전체 초기화
          </Button>
        </div>
        <p>
          색상은 테마별로, 나머지는 두 테마에 함께 반영돼요. 새로고침하면
          초기화돼요.
        </p>
        {groups[group].map(([key, label, min, max, step = 1]) => {
          const prop = "--" + key,
            id = keyFor(key, min),
            initial = base[theme][prop],
            value = values[id] ?? initial;
          const unit = initial.match(/(px|em)$/)?.[0] ?? "";
          return (
            <div key={key} className="tokenField">
              <label htmlFor={prop}>{label}</label>
              <output htmlFor={prop}>
                {value !== initial && <del>{initial}</del>} {value}
              </output>
              <Button
                size="icon"
                aria-label={label + " 초기화"}
                disabled={value === initial}
                onClick={() => edit(id, initial, initial)}
              >
                <RotateCcw />
              </Button>
              {min === undefined ? (
                <input
                  id={prop}
                  type="color"
                  value={value}
                  onChange={(e) => edit(id, e.target.value, initial)}
                />
              ) : (
                <input
                  id={prop}
                  type="range"
                  value={parseFloat(value)}
                  min={min}
                  max={max}
                  step={step}
                  onChange={(e) => edit(id, e.target.value + unit, initial)}
                />
              )}
              <code>{prop}</code>
            </div>
          );
        })}
      </section>
      <section className="labStage" aria-label="예시 화면">
        <div className="actions">
          {scenes.map((s) => (
            <Button
              key={s}
              variant={scene === s ? "muted" : "ghost"}
              aria-pressed={scene === s}
              onClick={() => {
                setScene(s);
                if (s === "아이콘") setGroup("아이콘");
              }}
            >
              {s}
            </Button>
          ))}
          {scene === "원고" && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={rendered}
                  onChange={(e) => setRendered(e.target.checked)}
                />{" "}
                읽기
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={aside}
                  onChange={(e) => setAside(e.target.checked)}
                />{" "}
                Advisor 표시
              </label>
              <Button size="sm" onClick={() => setBody(note)}>
                예시 복원
              </Button>
            </>
          )}
        </div>
        <div
          className="studioPreview"
          style={{ ...style, colorScheme: theme } as CSSProperties}
        >
          {scene === "홈" ? (
            <div className="samplePage">
              <Home
                drafts={[{ ...draft, body }]}
                journal={journal}
                create={() => {
                  setBody("");
                  setScene("원고");
                  setRendered(false);
                }}
                edit={() => setScene("원고")}
                show={(v) =>
                  setHomeHint(
                    v === "growth"
                      ? "성장 기록은 실제 작업실에서 확인할 수 있어요."
                      : "학습 키워드는 실제 작업실에서 확인할 수 있어요.",
                  )
                }
              />
              <p role="status">{homeHint}</p>
            </div>
          ) : scene === "아이콘" ? (
            <IconCatalog />
          ) : scene === "구성 요소" ? (
            <div className="samplePage">
              <Controls />
            </div>
          ) : scene === "Advisor" ? (
            <Advisor />
          ) : (
            <div className={aside ? "sampleDesk withAdvisor" : "sampleDesk"}>
              <div className="manuscript">
                <div className="noteScroll">
                  <div className="paper">
                    {rendered ? (
                      <Markdown body={body} />
                    ) : (
                      <CodeMirror
                        theme="none"
                        value={body}
                        onChange={setBody}
                        extensions={liveMarkdown}
                        basicSetup={setup}
                      />
                    )}
                  </div>
                </div>
              </div>
              {aside && <Advisor />}
            </div>
          )}
        </div>
        <small>
          예시 전용 · 실제 노트 저장과 Advisor 전송은 실행되지 않아요.
        </small>
      </section>
    </div>
  );
}
