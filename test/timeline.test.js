// Tests for the saved notes file and the deal timeline built from several
// of them: what is saved, the strict check on load, the order of calls and
// the word check that marks a next step no later call mentions.
const test = require("node:test");
const assert = require("node:assert/strict");
const Transcript = require("../transcript.js");
const Dates = require("../dates.js");
const Extract = require("../extract.js");
const Sample = require("../sample.js");
const Report = require("../report.js");
const Timeline = require("../timeline.js");

// The saved record of one made-up call, as the page would build it.
function saved(title, callDate, transcript, sellers) {
  const parsed = Transcript.parse(transcript);
  const found = Extract.extract(parsed, { callDate, sellers: sellers || [], words: Extract.defaultWords(), fields: Extract.defaultFields() }, Dates);
  return Timeline.record({ title, callDate }, found, parsed.turns);
}
const exampleCalls = [{ title: Sample.TITLE, callDate: Sample.CALL_DATE, transcript: Sample.TRANSCRIPT }].concat(Sample.LATER_CALLS);
const exampleRecords = () => exampleCalls.map((call) => saved(call.title, call.callDate, call.transcript, Sample.SELLERS).record);
const clone = (value) => JSON.parse(JSON.stringify(value));
const first = () => clone(exampleRecords()[0]);

// ---- Saving ----

test("a saved record holds the call name, the date, the next steps, the objections, the open questions and a word list, and nothing else", () => {
  const made = saved(Sample.TITLE, Sample.CALL_DATE, Sample.TRANSCRIPT, Sample.SELLERS);
  assert.equal(made.ok, true);
  assert.deepEqual(Object.keys(made.record), ["format", "version", "title", "callDate", "steps", "objections", "questions", "words"]);
  assert.equal(made.record.format, "call-transcript-to-crm-notes saved notes");
  assert.equal(made.record.version, 1);
  assert.equal(made.record.title, Sample.TITLE);
  assert.equal(made.record.callDate, "2026-12-15");
  assert.deepEqual([made.record.steps.length, made.record.objections.length, made.record.questions.length], [5, 3, 2]);
  assert.deepEqual(made.record.steps[0], { quote: "I'll send the integration guide and a sample export by Friday.", owner: "Ibrahim Castellane", due: "2026-12-18", said: "by Friday", time: "00:02:05" });
  assert.deepEqual(Object.keys(made.record.objections[0]), ["quote", "speaker", "time"]);
  assert.deepEqual(Object.keys(made.record.questions[0]), ["quote", "speaker", "time", "reason"]);
});

test("every quote in a saved record is a piece of the transcript", () => {
  const record = exampleRecords()[0];
  record.steps.concat(record.objections, record.questions).forEach((item) => assert.ok(Sample.TRANSCRIPT.includes(item.quote), item.quote));
});

test("the word list is sorted, distinct, in small letters, and does not keep the transcript in order", () => {
  const words = exampleRecords()[0].words;
  assert.deepEqual(words, words.slice().sort());
  assert.equal(new Set(words).size, words.length);
  words.forEach((word) => assert.match(word, /^[\p{Ll}\p{N}]{4,30}$/u));
  assert.equal(words.length, 71);
  assert.ok(words.includes("integration"));
  // Common words, short words and bare numbers are not kept.
  for (const word of ["that", "with", "friday", "14", "000", "the"]) assert.ok(!words.includes(word), word);
});

test("a call with no date is not saved, and neither is an empty one", () => {
  assert.deepEqual(saved("A call", "", "Dana Whitlock: I'll send the deck."), { ok: false, message: Timeline.MESSAGES.date });
  assert.deepEqual(saved("A call", "2026-02-30", "Dana Whitlock: I'll send the deck."), { ok: false, message: Timeline.MESSAGES.date });
  assert.deepEqual(saved("A call", "2026-12-15", ""), { ok: false, message: Timeline.MESSAGES.empty });
});

test("text that goes into a saved record is one clean line, cut at its limit", () => {
  const made = Timeline.record(
    { title: "A\u0000 call\u202e\n" + "x".repeat(200), callDate: "2026-12-15" },
    { steps: [{ quote: "I'll  send\tit.\u200b", owner: "Dana\nWhitlock", dueIso: "not a date", dueText: "by Friday", time: "00:01" }], objections: [{ quote: "", speaker: "x", time: "" }], questions: "no" },
    [{ text: "I'll send it." }]
  );
  assert.equal(made.record.title.length, 80);
  assert.doesNotMatch(made.record.title, /[\u0000\u202e\n]/);
  assert.deepEqual(made.record.steps, [{ quote: "I'll send it.", owner: "Dana Whitlock", due: "", said: "by Friday", time: "00:01" }]);
  assert.deepEqual(made.record.objections, []);
  assert.deepEqual(made.record.questions, []);
});

test("a saved file is JSON text that ends with a line break", () => {
  const text = Timeline.serialize(exampleRecords()[0]);
  assert.match(text, /^\{\n "format": "call-transcript-to-crm-notes saved notes",\n "version": 1,/);
  assert.ok(text.endsWith("}\n"));
  assert.equal(Timeline.FILE_NAME, "call-transcript-to-crm-notes-saved.json");
});

// ---- Loading ----

test("a saved file loads back to exactly what was saved, for each of the three example calls", () => {
  exampleRecords().forEach((record) => {
    const back = Timeline.read(Timeline.serialize(record));
    assert.equal(back.ok, true);
    assert.deepEqual(back.record, record);
  });
});

test("a saved file written with Windows line breaks loads the same", () => {
  const record = exampleRecords()[1];
  assert.deepEqual(Timeline.read(Timeline.serialize(record).replace(/\n/g, "\r\n")).record, record);
});

// A file pinned as it was first written, so a later change cannot stop it loading.
const PINNED = '{"format":"call-transcript-to-crm-notes saved notes","version":1,"title":"A pinned call","callDate":"2026-11-03","steps":[{"quote":"I\'ll send the rollout plan by Friday.","owner":"Dana Whitlock","due":"2026-11-06","said":"by Friday","time":"00:04:10"}],"objections":[{"quote":"My concern is the rollout.","speaker":"Omar Vance","time":""}],"questions":[],"words":["concern","plan","rollout"]}';

test("a version 1 file pinned in this test still loads to the same record", () => {
  const back = Timeline.read(PINNED);
  assert.equal(back.ok, true);
  assert.deepEqual(back.record, JSON.parse(PINNED));
  assert.equal(Timeline.build([back.record]).summary, "1 call, from 2026-11-03. 1 next step, 1 objection and 0 open questions. Load a later call to check whether a next step was mentioned again.");
});

const notOurs = [
  ["an empty file", ""],
  ["plain text", "Dana Whitlock: I'll send the deck."],
  ["a list", "[]"],
  ["a number", "7"],
  ["null", "null"],
  ["an object with no format", '{"version":1}'],
  ["another tool's file", '{"format":"something else","version":1}'],
  ["a field template", '{"format":"call-transcript-to-crm-notes field template","version":1,"fields":[]}'],
  ["broken JSON", '{"format":"call-transcript-to-crm-notes saved notes",'],
  ["a format that is not text", '{"format":["call-transcript-to-crm-notes saved notes"],"version":1}'],
];
for (const [name, text] of notOurs) {
  test(`${name} is refused as not a saved notes file`, () => {
    assert.deepEqual(Timeline.read(text), { ok: false, message: Timeline.MESSAGES.json });
  });
}

test("a file from a newer version is refused, and says so", () => {
  const record = first();
  record.version = 2;
  assert.deepEqual(Timeline.read(JSON.stringify(record)), { ok: false, message: Timeline.MESSAGES.version });
});

test("a file that is too long, or is not text, is not read at all", () => {
  assert.deepEqual(Timeline.read(" ".repeat(Timeline.LIMITS.chars + 1)), { ok: false, message: Timeline.MESSAGES.large });
  for (const value of [null, undefined, 7, {}, []]) assert.deepEqual(Timeline.read(value), { ok: false, message: Timeline.MESSAGES.large });
});

// Each of these changes one thing in a good file. Every one must be refused whole.
const breaks = [
  ["a version of 0", (r) => (r.version = 0)],
  ["a version written as text", (r) => (r.version = "1")],
  ["a version of 1.5", (r) => (r.version = 1.5)],
  ["an extra part", (r) => (r.extra = "x")],
  ["a missing word list", (r) => delete r.words],
  ["a missing title", (r) => delete r.title],
  ["a title that is a number", (r) => (r.title = 7)],
  ["a title that is too long", (r) => (r.title = "x".repeat(81))],
  ["a title with a line break", (r) => (r.title = "A\ncall")],
  ["a title with a direction mark", (r) => (r.title = "A\u202ecall")],
  ["a title with a space at the end", (r) => (r.title = "A call ")],
  ["a title with two spaces together", (r) => (r.title = "A  call")],
  ["a call date that is not a day", (r) => (r.callDate = "2026-02-30")],
  ["a call date in another form", (r) => (r.callDate = "12/15/2026")],
  ["a call date that is a number", (r) => (r.callDate = 20261215)],
  ["a call date with text after it", (r) => (r.callDate = "2026-12-15T00:00")],
  ["steps that are not a list", (r) => (r.steps = {})],
  ["too many steps", (r) => (r.steps = Array.from({ length: 41 }, () => r.steps[0]))],
  ["a step that is text", (r) => (r.steps[0] = "I'll send it")],
  ["a step that is null", (r) => (r.steps[0] = null)],
  ["a step with an extra part", (r) => (r.steps[0].html = "<b>")],
  ["a step with no owner part", (r) => delete r.steps[0].owner],
  ["a step with an empty quote", (r) => (r.steps[0].quote = "")],
  ["a step with a quote that is too long", (r) => (r.steps[0].quote = "x".repeat(301))],
  ["a step with a quote that is a list", (r) => (r.steps[0].quote = ["x"])],
  ["a step with a null character in its quote", (r) => (r.steps[0].quote = "send\u0000it")],
  ["a step with a due date that is not a day", (r) => (r.steps[0].due = "2026-13-01")],
  ["a step with a due date in words", (r) => (r.steps[0].due = "Friday")],
  ["a step with an owner that is too long", (r) => (r.steps[0].owner = "x".repeat(61))],
  ["a step with a time that is too long", (r) => (r.steps[0].time = "0".repeat(13))],
  ["an objection with an extra part", (r) => (r.objections[0].word = "concern")],
  ["an objection with a speaker that is a number", (r) => (r.objections[0].speaker = 1)],
  ["too many objections", (r) => (r.objections = Array.from({ length: 31 }, () => r.objections[0]))],
  ["a question with no reason part", (r) => delete r.questions[0].reason],
  ["a question with a reason that is too long", (r) => (r.questions[0].reason = "x".repeat(121))],
  ["too many questions", (r) => (r.questions = Array.from({ length: 21 }, () => r.questions[0]))],
  ["words that are not a list", (r) => (r.words = "integration")],
  ["too many words", (r) => (r.words = Array.from({ length: 4001 }, (_, i) => "word" + i))],
  ["a word that is too short", (r) => r.words.push("abc")],
  ["a word that is too long", (r) => r.words.push("x".repeat(31))],
  ["a word with a capital", (r) => r.words.push("Integration")],
  ["a word with a space", (r) => r.words.push("two words")],
  ["a word with markup", (r) => r.words.push("<script>")],
  ["a word that is a number", (r) => r.words.push(1234)],
  ["a word that is null", (r) => r.words.push(null)],
];
for (const [name, change] of breaks) {
  test(`a saved file with ${name} is refused whole`, () => {
    const record = first();
    change(record);
    assert.deepEqual(Timeline.read(JSON.stringify(record)), { ok: false, message: Timeline.MESSAGES.shape });
  });
}

test("a file that tries to reach the prototype of an object is refused, and nothing is changed", () => {
  const text = Timeline.serialize(first()).replace('"version": 1,', '"version": 1, "__proto__": {"polluted": true},');
  assert.equal(Timeline.read(text).ok, false);
  const inside = Timeline.serialize(first()).replace('"owner":', '"__proto__": {"polluted": true}, "owner":');
  assert.equal(Timeline.read(inside).ok, false);
  const ctor = first();
  ctor.constructor = { prototype: { polluted: true } };
  assert.equal(Timeline.read(JSON.stringify(ctor)).ok, false);
  assert.equal({}.polluted, undefined);
});

test("no message about a refused file repeats anything from the file", () => {
  const marker = "MARKER-7f3a";
  const record = first();
  record.title = marker + "\n";
  record.extra = marker;
  for (const text of [JSON.stringify(record), marker, '{"format":"' + marker + '"}']) {
    const back = Timeline.read(text);
    assert.equal(back.ok, false);
    assert.ok(!JSON.stringify(back).includes(marker));
    assert.ok(Object.values(Timeline.MESSAGES).includes(back.message));
  }
});

test("a loaded record is a fresh copy that shares nothing with what was parsed", () => {
  const back = Timeline.read(Timeline.serialize(first())).record;
  assert.equal(Object.getPrototypeOf(back), Object.prototype);
  back.steps.forEach((step) => assert.deepEqual(Object.keys(step), ["quote", "owner", "due", "said", "time"]));
});

test("hostile text in a quote is kept as text and nothing more", () => {
  const record = first();
  record.steps[0].quote = '<img src=x onerror=alert(1)> =HYPERLINK("https://evil.example") [x](javascript:alert(1))';
  const back = Timeline.read(JSON.stringify(record));
  assert.equal(back.ok, true);
  assert.equal(back.record.steps[0].quote, record.steps[0].quote);
  const markdown = Timeline.markdown(Timeline.build([back.record]), Report.escapeMarkdown);
  assert.doesNotMatch(markdown, /<img|\]\(javascript:|https:\/\/evil/);
  assert.match(markdown, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

// ---- Key words ----

test("key words are words of four letters or more, without a final s and without common words", () => {
  assert.deepEqual(Timeline.keyWords("I'll send the integration guide and a sample export by Friday.", 60), ["integration", "guide", "sample", "export"]);
  assert.deepEqual(Timeline.keyWords("Both seat counts, and the SEATS again. Process the address.", 60), ["seat", "count", "process", "address"]);
  assert.deepEqual(Timeline.keyWords("I'm not sure, let me get back to you.", 60), []);
  assert.deepEqual(Timeline.keyWords("Call 555 0142 about 2026 and Q4 or 14000.", 60), []);
  assert.deepEqual(Timeline.keyWords(null, 60), []);
  assert.equal(Timeline.keyWords("alpha bravo charlie delta", 2).length, 2);
});

test("a very long text of made-up words is read without hanging", () => {
  const started = Date.now();
  const words = Timeline.keyWords(Array.from({ length: 60000 }, (_, i) => "word" + i).join(" "), Timeline.LIMITS.words);
  assert.equal(words.length, 4000);
  assert.ok(Date.now() - started < 4000);
});

// ---- The timeline ----

test("the example timeline has 3 calls, 11 next steps, 5 objections and 3 open questions, with 2 steps not mentioned again and 5 mentioned", () => {
  const timeline = Timeline.build(exampleRecords());
  assert.deepEqual(timeline.counts, { calls: 3, steps: 11, missing: 2, mentioned: 5, objections: 5, questions: 3, repeats: 0 });
  assert.equal(
    timeline.summary,
    "3 calls, from 2026-12-15 to 2027-01-12. 11 next steps, 5 objections and 3 open questions. 2 next steps from an earlier call are not mentioned in a later call, and 5 are mentioned again."
  );
  assert.deepEqual(timeline.calls.map((call) => call.heading), [
    "2026-12-15: Discovery call, Ostervane Outfitters (made-up example)",
    "2026-12-22: Technical follow-up, Ostervane Outfitters (made-up example)",
    "2027-01-12: Commercial review, Ostervane Outfitters (made-up example)",
  ]);
  assert.deepEqual(timeline.calls.map((call) => call.steps.map((step) => step.state)), [
    ["mentioned", "unchecked", "mentioned", "mentioned", "missing"],
    ["mentioned", "mentioned", "unchecked", "missing"],
    ["last", "last"],
  ]);
});

test("the two example steps that no later call mentions are named with the words that were looked for", () => {
  const timeline = Timeline.build(exampleRecords());
  const missing = [].concat(...timeline.calls.map((call) => call.steps.filter((step) => step.state === "missing")));
  assert.deepEqual(missing.map((step) => [step.quote, step.status]), [
    ["I will introduce you to Rosalind by email tomorrow.", "Not mentioned in any of the 2 later calls. Looked for: introduce, rosalind."],
    ["I will send the list of depot managers by Friday.", "Not mentioned in the later call. Looked for: list, depot, manager."],
  ]);
});

test("a step that is mentioned again names the first later call that holds its words, and the words", () => {
  const steps = Timeline.build(exampleRecords()).calls[0].steps;
  assert.equal(steps[0].status, "Mentioned again in the call of 2026-12-22, which holds: integration, guide, sample, export.");
  assert.equal(steps[2].status, "Mentioned again in the call of 2027-01-12, which holds: security.");
  assert.equal(steps[0].detail, 'Owner: Ibrahim Castellane. Due: 2026-12-18, said as "by Friday".');
  assert.equal(steps[0].where, "Ibrahim Castellane, 00:02:05");
});

test("calls are put in order of call date whatever order the files were loaded in", () => {
  const records = exampleRecords();
  const orders = [[2, 0, 1], [1, 2, 0], [2, 1, 0], [0, 2, 1]];
  const expected = JSON.stringify(Timeline.build(records));
  orders.forEach((order) => assert.equal(JSON.stringify(Timeline.build(order.map((i) => records[i]))), expected));
});

test("two calls on the same day keep the order they were loaded in", () => {
  const a = saved("Morning", "2026-12-15", "Dana Whitlock: I'll send the rollout plan.").record;
  const b = saved("Afternoon", "2026-12-15", "Dana Whitlock: The rollout plan is with you now.").record;
  assert.deepEqual(Timeline.build([a, b]).calls.map((call) => call.title), ["Morning", "Afternoon"]);
  assert.equal(Timeline.build([a, b]).calls[0].steps[0].state, "mentioned");
  assert.deepEqual(Timeline.build([b, a]).calls.map((call) => call.title), ["Afternoon", "Morning"]);
});

test("the same file loaded twice is used once, and the count says so", () => {
  const records = exampleRecords();
  const timeline = Timeline.build([records[0], clone(records[0]), records[1]]);
  assert.equal(timeline.counts.calls, 2);
  assert.equal(timeline.counts.repeats, 1);
});

test("a step is checked against later calls only, never against its own call or an earlier one", () => {
  const early = saved("One", "2026-12-01", "Dana Whitlock: The sandbox walkthrough is booked.").record;
  const late = saved("Two", "2026-12-08", "Dana Whitlock: I'll send the sandbox walkthrough notes.").record;
  const timeline = Timeline.build([early, late]);
  assert.equal(timeline.calls[1].steps[0].state, "last");
  assert.equal(timeline.counts.missing, 0);
});

test("a step with one key word needs that one word, and a step with more needs two", () => {
  const one = saved("One", "2026-12-01", "Dana Whitlock: I'll send the questionnaire.\nDana Whitlock: I'll send the pricing schedule and the rollout plan.").record;
  const hit = saved("Two", "2026-12-08", "Omar Vance: The questionnaire arrived. The pricing was fine.").record;
  const steps = Timeline.build([one, hit]).calls[0].steps;
  assert.equal(steps[0].state, "mentioned");
  // Only "pricing" is shared, and two are needed.
  assert.equal(steps[1].state, "missing");
  assert.equal(steps[1].status, "Not mentioned in the later call. Looked for: pricing, schedule, rollout, plan.");
});

test("one call alone asks for a later call, and nothing is marked", () => {
  const timeline = Timeline.build([exampleRecords()[0]]);
  assert.match(timeline.summary, /^1 call, from 2026-12-15\. 5 next steps, 3 objections and 2 open questions\. Load a later call/);
  assert.ok(timeline.calls[0].steps.every((step) => step.state === "last"));
});

test("no file gives an empty timeline, and anything that is not a list of records is ignored", () => {
  for (const value of [[], null, undefined, "x", [null, 7, "x"]]) {
    const timeline = Timeline.build(value);
    assert.equal(timeline.empty, true);
    assert.deepEqual(timeline.calls, []);
  }
});

test("a timeline holds up to 20 calls", () => {
  const records = Array.from({ length: 25 }, (_, i) => saved("Call " + i, "2026-11-" + String(i + 1).padStart(2, "0"), "Dana Whitlock: I'll send plan number " + i + ".").record);
  assert.equal(Timeline.build(records).counts.calls, 20);
});

test("a due date that was said but not worked out, and one that was not said, are both stated", () => {
  const record = saved("One", "2026-12-01", "Dana Whitlock: I'll send the plan.").record;
  assert.equal(Timeline.build([record]).calls[0].steps[0].detail, "Owner: Dana Whitlock. Due: not stated in this line.");
  record.steps[0].said = "by Friday";
  assert.equal(Timeline.build([record]).calls[0].steps[0].detail, 'Owner: Dana Whitlock. Due: said as "by Friday". The day was not worked out.');
  record.steps[0].owner = "";
  assert.match(Timeline.build([record]).calls[0].steps[0].detail, /^Owner: Unknown speaker\./);
});

test("the timeline says it is a simple word check made by rules, with no model", () => {
  assert.match(Timeline.NOTE, /No model was used and nothing was sent anywhere\./);
  assert.match(Timeline.NOTE, /a simple word check, not a reading of the calls/);
  assert.match(Timeline.NOTE, /two of its key words, or its only one/);
});

// ---- The Markdown ----

test("the Markdown of the example timeline lists each call in order with its three parts, and marks the steps not mentioned", () => {
  const markdown = Timeline.markdown(Timeline.build(exampleRecords()), Report.escapeMarkdown);
  assert.equal(markdown.split("\n")[0], "# Deal timeline across calls");
  assert.deepEqual(markdown.match(/^## .*$/gm), [
    "## 2026-12-15: Discovery call, Ostervane Outfitters (made-up example)",
    "## 2026-12-22: Technical follow-up, Ostervane Outfitters (made-up example)",
    "## 2027-01-12: Commercial review, Ostervane Outfitters (made-up example)",
  ]);
  assert.equal(markdown.match(/^\*\*Next steps\*\*$/gm).length, 3);
  assert.equal(markdown.match(/^\*\*Objections and concerns\*\*$/gm).length, 3);
  assert.equal(markdown.match(/^\*\*Open questions\*\*$/gm).length, 3);
  assert.equal(markdown.match(/^  - \*\*Not mentioned in /gm).length, 2);
  assert.match(markdown, /- "I'll send the integration guide and a sample export by Friday\." \(Ibrahim Castellane, 00:02:05\)\n  - Owner: Ibrahim Castellane\. Due: 2026-12-18, said as "by Friday"\.\n  - Mentioned again in the call of 2026-12-22/);
  assert.match(markdown, /Nothing found\.\n\n---\n\nBuilt only from saved notes files\./);
  assert.equal(markdown.split("\n").length, 85);
});

test("the Markdown of an empty timeline says no file is loaded", () => {
  assert.equal(Timeline.markdown(Timeline.build([]), Report.escapeMarkdown), "# Deal timeline across calls\n\nNo saved notes file is loaded.\n");
});

test("an email address in a quote cannot become a mention or a mail link in the Markdown", () => {
  const record = saved("One", "2026-12-01", "Dana Whitlock: I'll send it to omar@ostervane.example and @everyone.").record;
  const markdown = Timeline.markdown(Timeline.build([record]), Report.escapeMarkdown);
  assert.match(markdown, /omar@<!-- -->ostervane\.example and @<!-- -->everyone/);
  assert.doesNotMatch(markdown, /@[A-Za-z0-9]/);
});

test("a call name that tries to start a heading or a table stays one escaped line", () => {
  const record = first();
  record.title = "x | y # z *bold* [a](b)";
  const markdown = Timeline.markdown(Timeline.build([record]), Report.escapeMarkdown);
  assert.match(markdown, /^## 2026-12-15: x \\\| y \\# z \\\*bold\\\* \\\[a\\\]\(b\)$/m);
});
