import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addQuestion,
  chatHistory,
  newThread,
  appendCitation,
  citePassage,
  questionFlow,
  passageConversations,
  threadOptions,
  promptPreview,
  threadTurns,
  switchThread,
  quotedMessage,
  initialStudy,
  passage,
  locate,
  position,
  resumeAt,
  outstanding,
} from "../src/study.ts";
import {
  draftText,
  empty,
  loadJournal,
  parseDraft,
  publication,
} from "../src/model.ts";

const body =
  "청크 크기를 비교했다.\n\n긴 문맥이 필요한 경우\n\n판단을 보류한다.";
const start = body.indexOf("긴 문맥");
const source = passage(body, start, body.indexOf("\n", start));
const draft = { id: "test", title: "비교 기록", time: 8, body, refs: [] };

test("without edit history a unique match cannot prove that the original moved", () => {
  assert.equal(locate(body, source), start);
  assert.equal(locate(source.text + "\n다른 글", source), -1);
  assert.equal(locate(body + "\n" + source.text, source), -1);
  assert.equal(locate(body.replace(source.text, "짧은 문맥"), source), -1);
  const ambiguous = passage("중복\n중복", 0, 2);
  assert.equal(locate("중복", ambiguous), -1);
  assert.equal(source.text, "긴 문맥이 필요한 경우");
});

test("a private branch can be closed with two unanswered questions and resumed", () => {
  const goal = "비교할 조건 정하기";
  const step1 = addQuestion(
    {
      ...initialStudy,
      goal,
      pending: { source, text: "512가 유리할까?", reason: "동료 의견 확인" },
    },
    "a",
    1,
  );
  const step2 = addQuestion(
    {
      ...step1,
      pending: {
        source,
        parent: "a",
        text: "앞뒤 청크로 보완할까?",
        reason: "대안 탐색",
      },
    },
    "b",
    2,
  );
  const study = {
    ...step2,
    position: position(body, start + 2),
    finishedAt: 3,
  };
  const saved = loadJournal(
    JSON.stringify({ ...empty(), studies: { test: study } }),
  ).studies.test;
  assert.deepEqual(
    outstanding(saved).map((q) => q.id),
    ["a", "b"],
  );
  assert.equal(saved.questions[1].parent, "a");
  assert.equal(saved.questions[0].reason, "동료 의견 확인");
  assert.equal(saved.questions[1].goal, goal);
  assert.equal(resumeAt(body, saved.position), start + 2);
  assert.equal(saved.position.excerpt, source.text);
  saved.questions[0].answer = "내 실험이 필요하다.";
  saved.questions[0].answeredAt = 4;
  assert.deepEqual(
    outstanding(saved).map((q) => q.id),
    ["b"],
  );
  assert.equal(step1.questions[0].answer, "");
  assert.equal(saved.pending, undefined);
  assert.equal(
    addQuestion(
      { ...saved, pending: { text: " ", source, reason: "" } },
      "c",
      5,
    ).questions.length,
    2,
  );
});

test("resume respects UTF-16 offsets and relocates a moved paragraph", () => {
  const lines = "🔍 실험 내용 ".repeat(32);
  const cursor = position(lines, 70);
  assert.equal(resumeAt(lines, cursor), 70);
  assert.equal(resumeAt("앞부분\n" + body, position(body, start)), start + 4);
  assert.equal(resumeAt("바뀐 문서", cursor), 0);
  assert.equal(
    position(body + "\n\n", body.length + 2).excerpt,
    "판단을 보류한다.",
  );
});

test("legacy journals and public files stay independent of study fields", () => {
  assert.deepEqual(loadJournal(JSON.stringify(empty())), empty());
  const study = {
    ...initialStudy,
    goal: "비공개 목표",
    message: "입력 중",
    chat: [{ id: "q", question: "질문", answer: "비공개 답변" }],
    pending: { text: "비공개 질문", source, reason: "test" },
  };
  const withPrivateFields = {
    ...draft,
    study,
    position: position(body, start),
  };
  assert.equal(draftText(withPrivateFields), draftText(draft));
  assert.deepEqual(publication(withPrivateFields), publication(draft));
  assert.deepEqual(
    parseDraft({ name: "test.md", text: draftText(withPrivateFields) }),
    draft,
  );
});

test("chat sends only six answered pairs and no other journal fields", () => {
  const pairs = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    question: String(i),
    answer: "답",
    goal: "비공개",
  }));
  const history = chatHistory([
    ...pairs,
    { id: "8", question: "실패", error: "오류" },
  ]);
  assert.equal(history.length, 6);
  assert.deepEqual(history[0], { question: "1", answer: "답" });
  assert.deepEqual(
    chatHistory([{ ...pairs[0], answer: "🔍".repeat(5000) }])[0].answer,
    "🔍".repeat(4000),
  );
});

test("Advisor quotes only the selected lines and leaves the new question separate", () => {
  assert.equal(
    quotedMessage("첫 줄\r\n둘째 줄", "  이유는?  "),
    "> 첫 줄\n> 둘째 줄\n\n이유는?",
  );
  assert.equal(quotedMessage(undefined, "  새 질문 "), "새 질문");
  const j = empty();
  j.studies = {
    test: { ...initialStudy, message: "쓰던 질문", quote: "비공개 인용" },
  };
  const restored = loadJournal(JSON.stringify(j));
  assert.equal(restored.studies.test.quote, "비공개 인용");
  assert.equal(restored.studies.test.message, "쓰던 질문");
  assert.deepEqual(
    publication({ ...draft, study: restored.studies.test }),
    publication(draft),
  );
});

test("legacy turns stay linked, a new thread sends no other history, drafts round trip", () => {
  const legacy = {
    id: "turnA",
    question: "첫 관심사",
    answer: "이 답변은 원래 대화에만",
  };
  let study = {
    ...initialStudy,
    chat: [legacy],
    quote: "출발 구절",
    message: "이어서 작성",
  };
  study = { ...study, ...switchThread(study, "other") };
  assert.equal(study.quote, undefined);
  assert.equal(study.message, undefined);
  assert.deepEqual(chatHistory(threadTurns(study)), []);
  study.chat.push({
    thread: "other",
    id: "turnB",
    question: quotedMessage("본문에서", "두 번째 질문"),
    answer: "다른 답변",
  });
  assert.deepEqual(threadOptions(study), [
    ["other", "두 번째 질문"],
    ["main", "첫 관심사"],
  ]);
  study = { ...study, quote: "다른 구절", message: "추가 질문" };
  study = loadJournal(JSON.stringify({ ...empty(), studies: { test: study } }))
    .studies.test;
  study = { ...study, ...switchThread(study, "main") };
  assert.equal(study.quote, "출발 구절");
  assert.equal(study.message, "이어서 작성");
  assert.deepEqual(threadTurns(study), [legacy]);
  assert.deepEqual(chatHistory(threadTurns(study)), [
    { question: legacy.question, answer: legacy.answer },
  ]);
  study = { ...study, ...switchThread(study, "other") };
  assert.equal(study.message, "추가 질문");
  assert.equal(study.quote, "다른 구절");
  assert.deepEqual(
    threadTurns(study).map((t) => t.id),
    ["turnB"],
  );
});

test("a pasted log leaves the actual question visible and the transcript unchanged", () => {
  const log = "첫 문단\n\n둘째 문단";
  const question = "```text\n" + log + "\n```\n\n어떤 근거가 필요할까?\n다음 문장";
  const chat = [{ id: "a", question, answer: "답변" }];
  assert.deepEqual(promptPreview(question), {
    excerpt: log,
    text: "어떤 근거가 필요할까?\n다음 문장",
    title: "어떤 근거가 필요할까?",
  });
  assert.deepEqual(threadOptions({ ...initialStudy, chat }), [
    ["main", "어떤 근거가 필요할까?"],
  ]);
  assert.equal(chatHistory(chat)[0].question, question);
  assert.equal(promptPreview("```\n미완성").text, "```\n미완성");
});

test("empty threads don't accumulate and unsent questions stay private", () => {
  let study = { ...initialStudy, message: "개인 질문" };
  study = { ...study, ...switchThread(study, "blank") };
  study = { ...study, ...switchThread(study, "blank2") };
  assert.deepEqual(threadOptions(study), [
    ["blank2", "새 대화"],
    ["main", "작성 중 · 개인 질문"],
  ]);
  assert.equal(draftText({ ...draft, ...study }), draftText(draft));
});

test("a separate public title survives storage and only overrides publication", () => {
  const note = {
    ...draft,
    blog: {
      publicTitle: "독자가 읽을 제목",
      slug: "read",
      topics: "",
      description: "",
      images: [],
    },
  };
  const saved = parseDraft({ name: "test.md", text: draftText(note) });
  assert.equal(saved.title, draft.title);
  assert.equal(publication(saved).title, "독자가 읽을 제목");
  saved.blog.publicTitle = "   ";
  assert.equal(publication(saved).title, draft.title);
});

test("the plus button carries the citation alone, leaving a written draft intact", () => {
  const c = citePassage(body, source);
  let current = {
    ...initialStudy,
    chat: [{ id: "old", question: "지난 질문", answer: "이전 답" }],
    message: "입력 중",
    ...appendCitation(initialStudy, c),
  };
  const next = { ...current, ...newThread(current, "fresh") };
  assert.equal(next.quote, c.text);
  assert.deepEqual(next.citations, [c]);
  assert.deepEqual(threadTurns(next), []);
  assert.equal(next.message, undefined);
  const back = { ...next, ...switchThread(next, "main") };
  assert.equal(back.message, "입력 중");
  assert.equal(back.quote, c.text);
  const onlyQuote = { ...current, message: "" };
  const second = { ...onlyQuote, ...newThread(onlyQuote, "fresh") };
  assert.equal(second.threadDrafts.main, undefined);
  assert.equal(second.quote, c.text);
});

test("flow groups questions across threads by passage and keeps reasons local", () => {
  const c = citePassage(body, source);
  const turn = {
    id: "1",
    question: quotedMessage(c.text, "탐구"),
    reason: "내가 궁금한 이유",
    citations: [c],
    answer: "답변",
  };
  const chat = [
    turn,
    {
      id: "2",
      thread: "next",
      question: quotedMessage(c.text, "다른 관점"),
      citations: [c],
    },
    { id: "3", question: "추가 질문" },
  ];
  const groups = questionFlow(body, chat);
  assert.deepEqual(
    groups.map((g) => g.items.length),
    [2, 1],
  );
  assert.equal(groups[0].at, start);
  assert.deepEqual(
    groups[0].items.map((i) => i.prompt),
    ["탐구", "다른 관점"],
  );
  assert.equal(questionFlow("앞에 추가" + body, chat)[0].at, -1);
  assert.equal(questionFlow("다른 글", chat)[0].at, -1);
  assert.equal(questionFlow(body + source.text, chat)[0].at, -1);
  assert.deepEqual(chatHistory(chat), [
    { question: turn.question, answer: "답변" },
  ]);
  assert.equal(draftText({ ...draft, chat }), draftText(draft));
});

test("repeated passages use the selected context and never attach an Advisor answer to prose", () => {
  const body = "이유 A의 키워드. 이유 B의 키워드.";
  const at = body.lastIndexOf("키워드");
  const c = citePassage(body, passage(body, at, at + 3));
  const turn = {
    id: "1",
    question: quotedMessage("키워드", "왜?"),
    citations: [c],
  };
  assert.equal(questionFlow(body, [turn])[0].at, at);
  assert.equal(questionFlow("이유 A의 키워드.", [turn])[0].at, -1);
  assert.equal(
    questionFlow("키워드", [
      { ...turn, sourceTurn: "old", citations: undefined },
    ])[0].at,
    -1,
  );
  assert.equal(
    questionFlow("키워드", [
      { ...turn, citations: [{ text: "키워드", sourceTurn: "old" }] },
    ])[0].at,
    -1,
  );
});

test("multiple passages on one question have separate anchors without double counting", () => {
  const left = citePassage(body, passage(body, 0, 2));
  const right = citePassage(body, source);
  const chat = [
    {
      id: "x",
      question: quotedMessage(left.text + "\n" + right.text, "같은가?"),
      citations: [right, left, right],
    },
  ];
  assert.deepEqual(
    questionFlow(body, chat).map((g) => [
      g.at,
      g.items.length,
      g.items[0].prompt,
    ]),
    [
      [0, 1, "같은가?"],
      [start, 1, "같은가?"],
    ],
  );
});

test("one passage resumes one session directly even after repeated questions, legacy turns included", () => {
  const turn = { id: "1", question: quotedMessage(source.text, "맞아?") };
  const follow = { ...turn, id: "2", thread: "main" };
  const other = { ...turn, id: "3", thread: "other" };
  const choices = (chat) =>
    passageConversations(questionFlow(body, chat)[0]).map(
      (item) => item.turn.id,
    );
  assert.deepEqual(choices([turn]), ["1"]);
  assert.deepEqual(choices([turn, follow]), ["2"]);
  assert.deepEqual(choices([turn, other, follow]), ["2", "3"]);
});
