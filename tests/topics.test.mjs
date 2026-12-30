import test from "node:test";
import assert from "node:assert/strict";
import { chatHistory } from "../src/study.ts";
import {
  empty,
  loadJournal,
  draftText,
  parseDraft,
  publication,
} from "../src/model.ts";
import {
  addQuestion,
  question,
  newTopic,
  branchOptions,
  splitStudyReply,
  retryAsked,
  extractionPrompt,
  streamStudyBody,
  studyPrompt,
  inheritedStudy,
  branchNotes,
  appendExcerpt,
  ancestry,
  article,
  linkDraft,
  fromDraft,
  patchQuestion,
  patchArticle,
  parseSuggestions,
  suggestPrompt,
  toggleRef,
  publishedLink,
  locateLink,
} from "../src/topics.ts";
const draft = (id) => ({
  id,
  title: "기존 " + id,
  time: 1234,
  body: "원래 내용",
  refs: ["original"],
});
test("returning to a question offers only personal notes from its branches", () => {
  const t = newTopic("주제", "시작");
  const root = t.questions[0];
  const child = {
    ...question("질문 A", root.id),
    branch: { kind: "asked", turn: "1" },
    note: "내 설명",
    chat: [
      { id: "2", question: "다른 대화", answer: "AI 답", followUps: ["추천?"] },
    ],
  };
  const leaf = {
    ...question("질문 B", child.id),
    branch: { kind: "suggested", turn: "2" },
    note: "구체적인 조건",
  };
  const sibling = {
    ...question("질문 C", root.id),
    branch: { kind: "manual", turn: "1" },
    note: "다른 설명",
  };
  t.questions.push(
    child,
    leaf,
    sibling,
    { ...question("기존 원고", root.id), note: "원고 메모" },
    {
      ...question("미작성", child.id),
      branch: { kind: "manual", turn: "2" },
      note: " ",
    },
  );
  assert.deepEqual(branchNotes(t, child.id), [
    { id: leaf.id, title: leaf.title, note: leaf.note },
  ]);
  assert.deepEqual(
    branchNotes(t, root.id).map((x) => x.id),
    [child.id, leaf.id, sibling.id],
  );
  assert.deepEqual(branchNotes(t, sibling.id), []);
  assert.deepEqual(branchNotes(t, leaf.id), []);
  assert.equal(
    appendExcerpt("쓰던 질문", "   내 설명  "),
    "쓰던 질문\n\n내 설명",
  );
  assert.equal(appendExcerpt("", "내 설명"), "내 설명");
  assert.equal(appendExcerpt("쓰던 질문", ""), undefined);
  assert.equal(appendExcerpt("쓰던 질문\n\n내 설명", "내 설명"), undefined);
});
test("each branch inherits exactly through the chosen answer, even after reopening", () => {
  const t = newTopic("LLM", "시작");
  const root = t.questions[0];
  const turn = (id) => ({ id, question: "질문" + id, answer: "답" + id });
  root.chat = Array.from({ length: 10 }, (_, i) => turn(String(i)));
  root.chat[0].answer = "긴답".repeat(3000);
  const child = {
    ...question("GPU", root.id),
    branch: { turn: "7", kind: "asked", parentTitle: root.title },
  };
  const saved = root.chat.slice(0, 8);
  // The direct-send path runs before the new question is in the topic array.
  assert.deepEqual(inheritedStudy(t, child), { turns: saved, missing: false });
  child.chat = [turn("a"), turn("b")];
  const other = {
    ...question("CLI", root.id),
    branch: { turn: "2", kind: "suggested" },
    chat: [turn("sibling")],
  };
  const leaf = {
    ...question("메모리", child.id),
    branch: { turn: "a", kind: "manual" },
  };
  t.questions.push(child, other, leaf);
  root.title = "나중에 바꾼 제목";
  root.chat.push(turn("more"));
  child.chat.push(turn("later"));
  assert.ok(!studyPrompt(t, child, "다시").includes(root.title));
  const restored = loadJournal(JSON.stringify({ ...empty(), topics: [t] }))
    .topics[0];
  const contexts = restored.questions.map(
    (q) => inheritedStudy(restored, q).turns,
  );
  assert.deepEqual(contexts, [
    [],
    saved,
    saved.slice(0, 3),
    [...saved, turn("a")],
  ]);
  assert.equal(restored.questions[3].chat, undefined);
});
test("an unrelated question or a damaged branch never guesses the parent's history", () => {
  const t = newTopic("LLM", "시작");
  const root = t.questions[0];
  root.chat = [
    { id: "one", question: "이전", answer: "답" },
    { id: "two", question: "미완료" },
  ];
  const q = question("원고에서 만든 질문", root.id);
  assert.deepEqual(inheritedStudy(t, q), { turns: [], missing: false });
  const missing = { turns: [], missing: true };
  for (const turn of ["two", "unknown"]) {
    assert.deepEqual(
      inheritedStudy(t, { ...q, branch: { turn, kind: "manual" } }),
      missing,
    );
  }
  root.parent = root.id;
  root.branch = { turn: "one", kind: "asked" };
  assert.deepEqual(inheritedStudy(t, root), missing);
});
test("a pasted list remains a single message until questions are explicitly chosen", () => {
  const text = "1. 왜 도구가 필요한가?\r\n  1. CLI는 왜?\n\n - 웹은?";
  const t = newTopic("Agent", text);
  assert.equal(t.questions.length, 1);
  const q = t.questions[0];
  assert.equal(q.message, text);
  assert.equal(
    studyPrompt(t, q, text),
    "공부 중인 주제와 질문: Agent\n지금 질문: " + text,
  );
  assert.deepEqual(
    branchOptions({ question: text, followUps: ["웹은?", "왜 앱일까?"] }, [
      question("CLI는 왜?"),
    ]),
    {
      asked: [],
      original: ["왜 도구가 필요한가?", "웹은?"],
      suggested: ["왜 앱일까?"],
    },
  );
  assert.equal(t.plans.length, 0);
  assert.equal(newTopic("Agent", "  ").questions[0].title, "Agent");
});
test("one utterance can have several grounded questions and separate suggestions", () => {
  const message = "CLI가 왜 필요하고 웹으로 가능한지도 궁금해";
  const asked = [
    { text: "CLI가 왜 필요할까?", quote: "CLI가 왜 필요하고" },
    { text: "웹으로 가능할까?", quote: "웹으로 가능한지도" },
  ];
  const json = JSON.stringify({
    asked: [
      ...asked,
      { text: "CLI가왜필요할까？", quote: "CLI가" },
      { text: "기존 질문?", quote: "지난 이야기" },
      { text: "잘못된 질문", quote: "궁금해" },
      { text: "다른 질문?", quote: "" },
      null,
    ],
    suggested: ["웹으로 가능할까?", "권한은?", "비용은?", "초과?"],
  });
  const raw = "설명입니다.\n\n[[STUDIO_QUESTIONS]]\n" + json;
  const result = splitStudyReply(raw, message);
  assert.deepEqual(result, {
    answer: "설명입니다.",
    asked,
    followUps: ["권한은?", "비용은?"],
  });
  const turn = { id: "t", time: 1, question: message, ...result };
  assert.deepEqual(
    branchOptions(turn, [question("CLI가 왜 필요할까"), question("권한은?")]),
    { asked: [asked[1]], original: [], suggested: ["비용은?"] },
  );
  assert.deepEqual(chatHistory([turn]), [
    { question: message, answer: "설명입니다." },
  ]);
  const t = newTopic("LLM", message);
  t.questions[0].chat = [turn];
  const child = {
    ...question(asked[0].text, t.focus, asked[0].quote),
    branch: { turn: "t", kind: "asked" },
  };
  t.questions.push(child);
  assert.deepEqual(
    loadJournal(JSON.stringify({ ...empty(), topics: [t] })).topics[0]
      .questions,
    JSON.parse(JSON.stringify(t.questions)),
  );
});
test("later turns only accept quotes in that message and don't split lines into intents", () => {
  const message = "예를 들어\n그럼 그걸 GPU로 돌리면 왜 빨라지는지 궁금해";
  const row = {
    text: "GPU에서 Transformer는 왜 빨라질까?",
    quote: "그걸 GPU로 돌리면 왜 빨라지는지",
  };
  const turn = { question: message, answer: "현재 답변" };
  const prompt = extractionPrompt("학습", turn, {
    question: "Transformer란?",
    answer: "병렬 계산",
  });
  assert.ok(
    prompt.endsWith(message) &&
      prompt.includes("병렬 계산") &&
      !prompt.includes(turn.answer),
  );
  assert.ok(
    extractionPrompt(
      "a".repeat(120),
      { question: "b".repeat(3400) },
      { question: "c".repeat(3400), answer: "d".repeat(3000) },
    ).length <= 4000,
  );
  const asked = retryAsked(
    JSON.stringify([row, { text: "이전 질문?", quote: "병렬 계산" }]),
    message,
  );
  assert.deepEqual(branchOptions({ ...turn, asked }, []), {
    asked: [row],
    original: [],
    suggested: [],
  });
  assert.deepEqual(branchOptions({ ...turn, asked: [] }, []), {
    asked: [],
    original: [],
    suggested: [],
  });
  assert.throws(() =>
    retryAsked(
      JSON.stringify([{ text: "근거 없음?", quote: "현재 답변" }]),
      message,
    ),
  );
});
test("the streamed answer hides incomplete and malformed question metadata", () => {
  const suffix =
    "[[STUDIO_QUESTIONS]]\n" + JSON.stringify({ asked: [], suggested: [] });
  for (let i = 1; i <= suffix.length; i++) {
    assert.equal(streamStudyBody("본문\n" + suffix.slice(0, i)).trim(), "본문");
  }
  for (const tail of ["", "{", "error"]) {
    assert.deepEqual(splitStudyReply("본문\n[[STUDIO_QUESTIONS]]\n" + tail), {
      answer: "본문",
    });
  }
  assert.deepEqual(splitStudyReply("본문\n" + suffix), {
    answer: "본문",
    asked: [],
    followUps: [],
  });
});
test("the heading never truncates the submitted message and follow-ups stay out of the answer", () => {
  const long = "설명".repeat(500) + "\n\n예시도 알려 줘.";
  const t = newTopic("", long);
  assert.equal(t.questions[0].message, long);
  assert.equal(t.title.length, 120);
  assert.ok(studyPrompt(t, t.questions[0], long).endsWith(long));
  const reply =
    "설명입니다.\n\n[이어 묻기]\nAttention은 왜 필요할까?\n예시가 있을까?";
  assert.deepEqual(splitStudyReply(reply), {
    answer: "설명입니다.",
    followUps: ["Attention은 왜 필요할까?", "예시가 있을까?"],
  });
  for (const answer of [
    "짧은 설명",
    "본문\n[이어 묻기]\n질문이 아님",
    "본문\n[이어 묻기]\n예시?\n이후 설명",
  ]) {
    assert.deepEqual(splitStudyReply(answer), { answer });
  }
});
test("opening topics never rewrites old drafts or study records, even across nested origins", () => {
  const j = {
    ...empty(),
    extra: 27,
    studies: {
      a: {
        goal: "시작",
        questions: [],
        chat: [
          {
            id: "first",
            question: "질문",
            answer: "AI 답변",
            reflection: { text: "직접 작성" },
          },
        ],
        versions: [{ title: "예전", body: "옛날 내용" }],
      },
      b: {
        goal: "",
        questions: [],
        origin: { parent: "a", question: "두 번째", conclusion: "판단" },
      },
      c: { goal: "", origin: { parent: "b" }, questions: [] },
    },
  };
  const a = draft("a"),
    b = draft("b"),
    c = draft("c"),
    d = draft("d");
  const before = JSON.stringify(j),
    body = draftText(a);
  const t = fromDraft(a, [d, c, b, a], j);
  assert.equal(t.plans.length, 3);
  assert.equal(t.questions.length, 4);
  assert.equal(t.questions[1].note, "직접 작성");
  assert.equal(ancestry(t, t.questions.at(-1).id).length, 3);
  assert.equal(JSON.stringify(j), before);
  assert.equal(draftText(a), body);
  assert.deepEqual(
    loadJournal(JSON.stringify({ ...j, topics: [t] })).studies,
    j.studies,
  );
  assert.equal(loadJournal(before).extra, 27);
  assert.equal(linkDraft(t, a, j).plans.length, 3);
  assert.equal(parseDraft({ name: "a.md", text: body }).body, a.body);
});
test("branches and plans do not create drafts. A single private record can support multiple articles", () => {
  const root = newTopic("Agent");
  const a = question("CLI", root.focus),
    b = question("폴더", a.id);
  let t = addQuestion(addQuestion(root, a), b);
  assert.equal(t.plans.length, 0);
  assert.deepEqual(
    ancestry(t, b.id).map((q) => q.title),
    ["Agent", "CLI", "폴더"],
  );
  t = patchQuestion(t, a.id, { note: "비공개 메모" });
  const p = article("A", [a.id, b.id]),
    r = article("B", [b.id]);
  t.plans = [p, r];
  t = patchArticle(t, r.id, { refs: toggleRef(r.refs, a.id) });
  assert.deepEqual(t.plans[1].refs, [b.id, a.id]);
  assert.deepEqual(t.plans[0].refs, [a.id, b.id]);
  assert.equal(p.draft, undefined);
  assert(
    !JSON.stringify(publication({ ...draft("a"), topics: [t] })).includes(
      "비공개 메모",
    ),
  );
  const restored = loadJournal(JSON.stringify({ ...empty(), topics: [t] }));
  assert.deepEqual(restored.topics[0].plans, t.plans);
});
test("read links never guess ambiguous passages or expose unpublished drafts", () => {
  assert.equal(locateLink("앞 뒤 뒤", { passage: "뒤", offset: 2 }), 2);
  assert.equal(locateLink("앞 뒤 뒤", { passage: "뒤", offset: 3 }), -1);
  assert.equal(locateLink("앞 뒤", { passage: "뒤", offset: 0 }), 2);
  assert.equal(publishedLink(draft("a")), undefined);
  assert.match(
    publishedLink({
      ...draft("a"),
      blog: { published: { slug: "web-memory" } },
    }),
    /posts\/web-memory\//,
  );
  assert.equal(
    publishedLink({
      ...draft("a"),
      blog: { published: { slug: "../private" } },
    }),
    undefined,
  );
});
test("grouping suggestions are bounded, reject unknown and duplicate ids, never carry model-supplied draft ids", () => {
  let t = newTopic("A");
  for (let i = 0; i < 45; i++) t = addQuestion(t, question("질문".repeat(150)));
  assert(suggestPrompt(t).text.length <= 4000);
  const p = parseSuggestions(
    '[{"title":"묶음","refs":[1,1,2,0,"3",99],"draft":"secret"}]',
    t.questions,
  );
  assert.deepEqual(
    p[0].refs,
    t.questions.slice(0, 2).map((q) => q.id),
  );
  assert.equal(p[0].draft, undefined);
  assert.throws(() =>
    parseSuggestions('[{"title":"X","refs":[100]}]', t.questions),
  );
  assert.throws(() => parseSuggestions("no", t.questions));
});
