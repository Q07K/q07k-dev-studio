import { test } from "node:test";
import assert from "node:assert/strict";
import {
  peerContext,
  draftOpeningRequest,
  freshOpeningMode,
  openingMode,
  openingRequest,
  relatedRequest,
  readResearch,
  readOpening,
  directQuestion,
} from "../src/peerQuestions.ts";
import {
  addQuestion,
  chatHistory,
  isPeerThread,
  peerThread,
  savedReplies,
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

test("원고 안에서는 설정과 무관하게 원고 질문으로 시작하고, 새 노트는 기존 선택을 따른다", () => {
  const context = peerContext(
    { id: "a", title: "최근 원고", body: "자료" },
    [],
    empty(),
    [],
  );
  for (const auto of [false, true, "related"])
    assert.equal(freshOpeningMode(true, context, auto), "draft");
  assert.equal(freshOpeningMode(false, context, false), undefined);
  assert.equal(freshOpeningMode(false, context, "related"), "related");
  assert.equal(
    freshOpeningMode(
      false,
      peerContext({ id: "x", title: "", body: "" }, [], empty(), []),
      "related",
    ),
    "news",
  );
});

test("동료가 원고 중간의 선택과 뒤의 근거를 함께 읽고, 다른 대화와 이미지는 제외한다", () => {
  const prior = readOpening(
    "peer-a",
    "draft",
    JSON.stringify({ topic: "문서", question: "왜 검색하나요?" }),
    new Set(),
  );
  const draft = {
    title: "문서 갱신",
    body:
      "첫 문단\n" +
      "가".repeat(2000) +
      "\n## 중간 주장\n" +
      "나".repeat(2000) +
      "\n마지막 근거 ![비공개](private.png) user@example.com https://example.com",
  };
  const input = draftOpeningRequest(draft, {
    opening: prior,
    threadDrafts: { b: { opening: { ...prior, answer: "직접 넣으면요?" } } },
    chat: [
      prior,
      { question: "비공개 답변", answer: "조언" },
      directQuestion("peer-x", "직접 쓴 질문?"),
    ],
  });
  assert.deepEqual(input.avoid, ["왜 검색하나요?", "직접 넣으면요?"]);
  assert.match(input.text, /첫 문단[\s\S]+## 중간 주장[\s\S]+마지막 근거/);
  assert.doesNotMatch(
    JSON.stringify(input),
    /example.com|private.png|비공개|조언|직접 쓴 질문/,
  );
  assert.equal(chatHistory([prior])[0].answer, "왜 검색하나요?");
  assert.equal(prior.peerSource, undefined);
  assert.deepEqual(
    draftOpeningRequest(draft, { opening: prior }, [
      prior,
      { ...prior, answer: "다른 방식은요?" },
    ]).avoid,
    ["왜 검색하나요?", "다른 방식은요?"],
  );
  assert.equal(draftOpeningRequest({ title: "", body: "  " }, {}), undefined);
  const long = draftOpeningRequest(
    {
      title: "",
      body: "시작" + "가".repeat(11000) + "핵심" + "나".repeat(11000) + "끝",
    },
    {},
  );
  assert.ok(long.text.length <= 16000);
  assert.match(long.text, /시작[\s\S]+핵심[\s\S]+끝/);
  for (const question of ["문장을 고치세요.", "이유는요? 대안은요?"])
    assert.throws(() =>
      readOpening(
        "peer-b",
        "draft",
        JSON.stringify({ topic: "주제", question }),
        new Set(),
      ),
    );
});

test("개인 질문은 현재 글과 담은 말을 우선하고 다른 원고 본문과 대화 전체를 보내지 않는다", () => {
  const active = {
    id: "a",
    title: "검색",
    body: "첫 문장 ![x](private.png)" + "가".repeat(1700) + "끝",
  };
  const journal = {
    ...empty(),
    studies: {
      a: {
        chat: [
          { question: "개인 대화", savedReply: "담은 문장" },
          { peerIntro: "study", question: "최근 주제", answer: "이전 질문" },
        ],
        keywords: [{ word: "RAG" }],
      },
    },
  };
  const context = peerContext(
    active,
    [{ id: "b", title: "", body: "다른 원고" }],
    journal,
    [{ title: "임베딩" }],
  );
  assert.equal(openingMode(context, true), "study");
  const raw = openingRequest("study", () => context);
  for (const term of [
    "첫 문장",
    "끝",
    "RAG",
    "임베딩",
    "담은 문장",
    "이전 질문",
  ])
    assert.ok(raw.includes(term));
  assert.doesNotMatch(raw, /private.png|개인 대화|다른 원고/);
  assert.ok(raw.length < 1300);
  const none = peerContext(
    { id: "blank", title: "", body: "" },
    [],
    empty(),
    [],
  );
  assert.equal(openingMode(none, false), "news");
  assert.throws(() => openingRequest("study", () => none));
});

test("목록 밖의 개념과 원고에 없는 연구 용어도 추론한 검색어로 쓸 수 있다", () => {
  const data = peerContext(
    {
      id: "draft",
      title: "BM25 vs ColBERT",
      body: "고객명 ABC, 문서마다 단어가 조금씩 다른데 어떡하지?",
    },
    [],
    empty(),
    [],
  );
  assert.equal(openingMode(data, true, "related"), "related");
  const input = openingRequest("study", () => data);
  assert.match(input, /BM25 vs ColBERT/);
  assert.doesNotMatch(input, /late interaction/);
  const terms = ["BM25", "ColBERT", "late interaction retrieval"];
  const plan = relatedRequest(JSON.stringify(terms), undefined, "2026-12-20");
  assert.deepEqual(JSON.parse(JSON.stringify(plan)), {
    today: "2026-12-20",
    terms,
  });
  assert.doesNotMatch(JSON.stringify(plan), /ABC|고객명|문서/);
});

test("검색어를 추론할 때 공부한 이유를 참고하고 명시된 연락처와 내부 이름을 가린다", () => {
  const data = peerContext(
    {
      id: "d",
      title: "검색",
      body: "회사명: Orchid, 담당자: 홍길동, person@example.com 010-5555-1234",
    },
    [],
    {
      ...empty(),
      studies: {
        d: { keywords: [{ word: "BM25", meaning: "문서 길이 영향" }] },
      },
    },
    [{ title: "ColBERT", body: "토큰별로 비교" }],
  );
  const input = openingRequest("study", () => data);
  assert.match(input, /문서 길이 영향/);
  assert.match(input, /토큰별로 비교/);
  assert.doesNotMatch(input, /Orchid|홍길동|example|5555/);
});

test("검색어 누락, 예상 밖 필드, 주소, 연락처가 있으면 웹 요청을 만들지 않는다", () => {
  for (const raw of [
    "[]",
    "not json",
    '{"terms":["BM25"],"context":"사내"}',
    '["org.example.com"]',
    '["john@example.com"]',
    '["BM25","/private/data"]',
  ]) {
    assert.equal(relatedRequest(raw), undefined);
  }
});

test("연결할 원문은 실제로 열었던 주소와 발표일, 구체적인 결과가 필요하다", () => {
  const paper = {
    title: "자료",
    url: "https://example.com/paper",
    date: "2026-12-08",
    finding: "검색 결과를 재정렬함",
  };
  const read = (patch, urls = [paper.url]) =>
    readResearch(
      JSON.stringify({ ...paper, ...patch }),
      new Set(urls),
      undefined,
      Date.parse("2026-12-20"),
    );
  assert.deepEqual(read({}), paper);
  assert.throws(() => read({ finding: "" }));
  assert.throws(() => read({ date: "2025-12-08" }));
  assert.throws(() => read({}, []));
  assert.match(
    chatHistory([
      { question: "검색", answer: "언제 쓰나요?", peerSource: read({}) },
    ])[0].question,
    /재정렬함/,
  );
});

test("최신 자료 검색은 개인 기록을 읽지 않고 최근에 직접 연 원문만 표시한다", () => {
  const today = "2026-12-20";
  const previous = directQuestion("peer-1", "비공개 내용?");
  assert.deepEqual(
    JSON.parse(openingRequest("news", () => assert.fail(), previous, today)),
    { today },
  );
  const url = "https://example.com/paper";
  const opened = new Set([url]);
  const read = (patch) =>
    readOpening(
      "peer-1",
      "news",
      JSON.stringify({
        question: "검색 결과가 달라지면요?",
        topic: "검색",
        title: "논문 제목",
        date: today,
        url,
        ...patch,
      }),
      opened,
      previous,
      Date.parse(today),
    );
  assert.equal(read().peerSource.url, url);
  assert.match(chatHistory([read()])[0].question, /논문 제목/);
  assert.throws(() => read({ url: "https://example.com/other" }));
  assert.throws(() => read({ date: "2025-01-01" }));
  assert.throws(() => read({ date: "2027-01-01" }));
  assert.throws(() => read({ question: "비공개 내용?" }));
});

test("첫 질문과 내가 한 첫 답을 분리하고 담은 말에는 그 질문을 연결한다", () => {
  const first = readOpening(
    "peer-1",
    "study",
    JSON.stringify({ topic: "LLM", question: "학습할 때 뭘 먼저 봤어요?" }),
    new Set(),
  );
  const chat = [
    first,
    { question: "토크나이저부터 봤어요", id: "a", savedReply: "토크나이저" },
  ];
  assert.deepEqual(savedReplies(chat), [
    { asked: first.answer, text: "토크나이저", id: "a" },
  ]);
  assert.deepEqual(chatHistory(chat), [
    { question: first.question, answer: first.answer },
  ]);
});

test("직접 적은 질문은 배경이나 의도를 덧붙이지 않고 초안과 함께 복원한다", () => {
  const question = "LLM 직접 처음부터 학습해보신분?";
  const opening = directQuestion("peer-1", question);
  assert.equal(opening.answer, question);
  assert.equal(directQuestion("peer-1", "LLM 학습"), undefined);
  const prior = {
    ...initialStudy,
    activeThread: "peer-1",
    opening,
    message: "저는",
  };
  const next = { ...prior, ...switchThread(prior, "main") };
  assert.equal(next.opening, undefined);
  const back = switchThread(next, "peer-1");
  assert.deepEqual(back.opening, opening);
  assert.equal(back.message, "저는");
});

test("답을 쓰기 전 대화를 옮겨도 직접 가져오거나 생성한 질문은 기록에 남는다", () => {
  for (const opening of [
    directQuestion("peer-1", "보캡은 어떻게 정했어요?"),
    readOpening(
      "peer-1",
      "study",
      JSON.stringify({ topic: "보캡", question: "처음부터 학습했어요?" }),
      new Set(),
    ),
    { peerIntro: true, question: "기존 예시", answer: "예시 질문" },
  ]) {
    const prior = { ...initialStudy, activeThread: "peer-1", opening };
    const next = { ...prior, ...switchThread(prior, "main") };
    const history = new Map(threadOptions(next));
    if (opening.peerIntro !== true) {
      assert.match(history.get("peer-1"), /보캡/);
      assert.deepEqual(switchThread(next, "peer-1").opening, opening);
    } else {
      assert.equal(history.has("peer-1"), false);
    }
  }
});

test("동료 대화는 일반 대화의 인용과 전송 전 입력을 가져오지 않는다", () => {
  const thread = peerThread("test");
  const study = { ...initialStudy, message: "작성 중", quote: "인용" };
  const peer = { ...study, ...switchThread(study, thread) };
  assert.equal(isPeerThread(peer.activeThread), true);
  assert.equal(peer.message, undefined);
  assert.equal(peer.quote, undefined);
  const back = switchThread(peer, "main");
  assert.equal(back.message, "작성 중");
  assert.equal(back.quote, "인용");
  assert.equal(isPeerThread(back.activeThread), false);
});

test("동료 대화도 최근 여섯 문답을 따라가고 담은 말을 별도로 보내지 않는다", () => {
  const turns = Array.from({ length: 9 }, (_, i) => ({
    question: String(i),
    answer: "대답",
    savedReply: "메모",
  }));
  const context = chatHistory([{ question: "취소됨" }, ...turns]);
  assert.deepEqual(
    context.map((t) => t.question),
    ["3", "4", "5", "6", "7", "8"],
  );
  assert.equal("savedReply" in context[0], false);
});

test("선택한 내 말에 앞서 동료가 보낸 질문을 연결한다", () => {
  const turns = [
    { id: "1", question: "규정 변경", answer: "무엇을 바꾸나요?" },
    {
      id: "2",
      question: "문서를 바꿔요.",
      error: "취소됨",
      savedReply: "문서",
    },
    {
      id: "3",
      question: "문서를 갱신해요.",
      answer: "알겠어요.",
      savedReply: "갱신해요.",
    },
  ];
  assert.deepEqual(savedReplies(turns), [
    { id: "2", asked: "무엇을 바꾸나요?", text: "문서" },
    { id: "3", asked: "무엇을 바꾸나요?", text: "갱신해요." },
  ]);
});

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
  const question =
    "```text\n" + log + "\n```\n\n어떤 근거가 필요할까?\n다음 문장";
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
