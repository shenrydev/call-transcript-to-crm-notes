// Tests for the seven sections, built from the rules and from a model's
// reply, with made-up quotes and hostile replies.
const test = require("node:test");
const assert = require("node:assert/strict");
const Transcript = require("../transcript.js");
const Dates = require("../dates.js");
const Extract = require("../extract.js");
const Verify = require("../verify.js");
const Notes = require("../notes.js");
const Sample = require("../sample.js");

const parsed = Transcript.parse(Sample.TRANSCRIPT);
const input = { title: Sample.TITLE, callDate: Sample.CALL_DATE, sellers: Sample.SELLERS };
function rules(text, options) {
  const read = Transcript.parse(text);
  const opts = Object.assign({ callDate: "2026-12-15", sellers: [], words: Extract.defaultWords(), fields: Extract.defaultFields() }, options || {});
  return Notes.fromRules({ title: "", callDate: opts.callDate, sellers: opts.sellers }, read, Extract.extract(read, opts, Dates));
}
const section = (notes, id) => notes.sections.find((part) => part.id === id);
const IDS = ["summary", "steps", "objections", "people", "numbers", "fields", "questions"];
const FIELDS = Extract.defaultFields();
const MADE_UP = "We will sign the order form before the holidays.";

// A reply as ai.js hands it over: checked for shape, not yet for quotes.
function reply(extra) {
  return Object.assign(
    {
      summary: "A discovery call about replacing a spreadsheet rota.",
      steps: [
        { step: "Send the integration guide", owner: "Ibrahim Castellane", due: "2026-12-18", quote: "I'll send the integration guide and a sample export by Friday." },
        { step: "Sign the order form", owner: "Odette Farnsby", due: "2026-12-23", quote: MADE_UP },
      ],
      objections: [{ objection: "Price once training is added", quote: "honestly I'm worried that is too expensive once training is added" }],
      people: [
        { name: "Rosalind Achterberg", role: "CFO, approves spend" },
        { name: "Bartholomew Quist", role: "Head of Legal" },
      ],
      numbers: [{ label: "Budget", value: "$45,000 for the first year", quote: "We have a budget of $45,000 for the first year" }],
      fields: [
        { field: "Budget stated", value: "$45,000", quote: "We have a budget of $45,000 for the first year" },
        { field: "timeline", value: "Live by March 1", quote: "realistically we want to be live by March 1" },
      ],
      questions: ["How long does CFO approval take?"],
    },
    extra || {}
  );
}
const ai = (extra, sent) => Notes.fromAi(input, reply(extra), sent || parsed.turns, Verify, FIELDS);

// ---- Both kinds ----

test("the notes always have the same seven sections in the same order", () => {
  assert.deepEqual(Notes.SECTIONS.map((part) => part.id), IDS);
  assert.deepEqual(rules(Sample.TRANSCRIPT).sections.map((part) => part.id), IDS);
  assert.deepEqual(rules("").sections.map((part) => part.id), IDS);
  assert.deepEqual(ai().sections.map((part) => part.id), IDS);
  assert.deepEqual(ai().sections.map((part) => part.title), Notes.SECTIONS.map((part) => part.title));
});

// ---- From the rules ----

test("rules-only notes say what they are, and are empty only when nothing was pasted", () => {
  const notes = rules(Sample.TRANSCRIPT);
  assert.equal(notes.mode, "rules");
  assert.equal(notes.note, Notes.RULES_NOTE);
  assert.equal(notes.empty, false);
  assert.equal(notes.unverified, null);
  assert.equal(rules("").empty, true);
  assert.equal(rules("  \n ").empty, true);
});

test("the top line says how the transcript was read", () => {
  assert.equal(rules(Sample.TRANSCRIPT).meta, "Read as lines with a timestamp and a speaker: 25 turns, 4 speakers, 2,230 characters.");
  assert.equal(rules("just one line").meta, "Read as plain text with no speaker names, one turn for each line: 1 turn, no speaker names, 13 characters.");
});

test("the call summary is never written by the rules", () => {
  for (const text of [Sample.TRANSCRIPT, "Dana Whitlock: In summary, we agreed to buy."]) {
    const summary = section(rules(text), "summary");
    assert.deepEqual([summary.needs, summary.note, summary.items], [true, Notes.NEEDS, []]);
  }
});

test("a next step shows its owner, its due date and the words the date was said in", () => {
  const steps = section(rules("[00:02:05] Ibrahim Castellane: I'll send the guide by Friday.", { sellers: ["Ibrahim Castellane"] }), "steps");
  assert.deepEqual(steps.items.map((item) => [item.quote, item.where, item.detail, item.owner, item.due, item.speaker, item.time]), [
    ["I'll send the guide by Friday.", "Ibrahim Castellane, 00:02:05", 'Owner: Ibrahim Castellane (seller\'s side). Due: 2026-12-18, said as "by Friday".', "Ibrahim Castellane", "2026-12-18", "Ibrahim Castellane", "00:02:05"],
  ]);
});

test("a next step with no date, or with no call date, says so", () => {
  assert.equal(section(rules("Dana Whitlock: I'll check."), "steps").items[0].detail, "Owner: Dana Whitlock. Due: not stated in this line.");
  const item = section(rules("Dana Whitlock: I'll send it by Friday.", { callDate: "" }), "steps").items[0];
  assert.equal(item.detail, 'Owner: Dana Whitlock. Due: said as "by Friday". Set the call date to work out the day.');
  assert.equal(item.due, "by Friday");
});

test("a turn with no timestamp is placed by its turn number, and one with no name by Unknown speaker", () => {
  assert.equal(section(rules("Dana Whitlock: I'll check."), "steps").items[0].where, "Dana Whitlock, turn 1");
  assert.equal(section(rules("i'll check on it"), "steps").items[0].where, "Unknown speaker, turn 1");
});

test("the objections note says whose lines were checked", () => {
  const text = "Maren Solvik: Any concern?\nOdette Farnsby: My concern is price.";
  assert.match(section(rules(text), "objections").note, /No speaker is marked as on the seller's side, so lines from every speaker are checked\./);
  const marked = section(rules(text, { sellers: ["Maren Solvik"] }), "objections");
  assert.match(marked.note, /from speakers you did not mark as on the seller's side/);
  assert.deepEqual(marked.items.map((item) => [item.label, item.quote, item.where]), [["concern", "My concern is price.", "Odette Farnsby, turn 2"]]);
});

test("a section that hit its cap says how many matched", () => {
  const text = Array.from({ length: 45 }, (_, i) => "Dana Whitlock: I'll send item " + i + ".").join("\n");
  assert.match(section(rules(text), "steps").note, /Showing 40 of 45 matches\.$/);
});

test("numbers are grouped by kind, each with who said it, and dates show what they work out to", () => {
  const numbers = section(rules(Sample.TRANSCRIPT, { sellers: Sample.SELLERS }), "numbers");
  assert.deepEqual(numbers.facts.map((fact) => [fact.label, fact.values.length]), [["Money", 3], ["Counts", 4], ["Dates", 6]]);
  assert.deepEqual(numbers.facts[0].values[0], { text: "$38,000", source: "Odette Farnsby, 00:02:40" });
  assert.deepEqual(numbers.facts[2].values[0], { text: "by Friday = 2026-12-18", source: "Ibrahim Castellane, 00:02:05" });
});

test("with no call date, the numbers note says dates are shown as said", () => {
  const numbers = section(rules("Dana Whitlock: I'll send it by Friday.", { callDate: "" }), "numbers");
  assert.match(numbers.note, /No call date is set/);
  assert.deepEqual(numbers.facts[0].values, [{ text: "by Friday", source: "Dana Whitlock, turn 1" }]);
});

test("the field table has one row for each field, filled or marked as needing a person", () => {
  const table = section(rules(Sample.TRANSCRIPT, { sellers: Sample.SELLERS }), "fields").table;
  assert.deepEqual(table.map((row) => row.field), FIELDS);
  assert.deepEqual(table[5], { field: "Budget stated", value: "$45,000", quote: "We have a budget of $45,000 for the first year, but honestly I'm worried that is too expensive once training is added.", where: "Odette Farnsby, 00:03:09", speaker: "Odette Farnsby", time: "00:03:09", needs: false, note: "" });
  assert.deepEqual(table[2], { field: "Stage evidence", value: "", quote: "", where: "", speaker: "", time: "", needs: true, note: "Needs a model or a person." });
});

test("the open questions note calls the check simple and says what it misses", () => {
  const questions = section(rules(Sample.TRANSCRIPT, { sellers: Sample.SELLERS }), "questions");
  assert.match(questions.note, /^A simple check, not a reading of the call\./);
  assert.match(questions.note, /It misses a question that was dodged in other words, and it can list one that was answered later\./);
  assert.deepEqual(questions.items.map((item) => [item.text, item.quote, item.where]), [
    ["The reply put the answer off.", "How long does her approval take?", "Maren Solvik, 00:03:52"],
    ["The reply put the answer off.", "What happens to our data if we cancel?", "Kwame Lindqvist, 00:04:40"],
  ]);
});

test("with no speaker names, the open questions section says the rules cannot tell", () => {
  assert.match(section(rules("who signs?\nnot sure"), "questions").note, /no speaker names, so the rules cannot tell who replied to whom/);
});

// ---- From a model ----

test("AI notes say what they are and count what passed and what failed", () => {
  const notes = ai();
  assert.equal(notes.mode, "ai");
  assert.equal(notes.note, Notes.AI_NOTE);
  assert.equal(notes.meta, "Written from the 25 turns you sent.");
  assert.deepEqual(notes.checked, { passed: 6, failed: 2 });
});

test("a next step whose quote was said is shown with who really said it and when", () => {
  const steps = section(ai(), "steps");
  assert.deepEqual(steps.items.map((item) => [item.text, item.where, item.detail, item.speaker, item.time]), [
    ["Send the integration guide", "Ibrahim Castellane, 00:02:05", "Owner: Ibrahim Castellane. Due: 2026-12-18.", "Ibrahim Castellane", "00:02:05"],
  ]);
});

test("a next step whose quote was never said is shown apart, never among the next steps", () => {
  const notes = ai();
  assert.ok(!section(notes, "steps").items.some((item) => item.quote === MADE_UP));
  assert.deepEqual(notes.unverified.items[0], {
    label: "Next step", text: "Sign the order form", detail: "Owner: Odette Farnsby. Due: 2026-12-23.", quote: MADE_UP, where: "", reason: "Not found in the transcript.", owner: "", due: "", speaker: "", time: "",
  });
  assert.equal(notes.unverified.title, "Not found in the transcript");
});

test("the speaker shown is the one who said the words, whatever owner the model named", () => {
  const notes = ai({ steps: [{ step: "Send the guide", owner: "Odette Farnsby", due: "", quote: "I'll send the integration guide and a sample export by Friday." }] });
  const item = section(notes, "steps").items[0];
  assert.equal(item.where, "Ibrahim Castellane, 00:02:05");
  assert.equal(item.detail, "Owner: Odette Farnsby. Due: not stated.");
});

test("an objection, a number and a field update each need a quote that was said", () => {
  const notes = ai({
    objections: [{ objection: "Too slow", quote: "Your product is far too slow for us." }],
    numbers: [{ label: "Seats", value: "500", quote: "We will need 500 seats on day one." }],
    fields: [{ field: "Timeline", value: "Next year", quote: "We cannot start until next year at the earliest." }],
    steps: [],
    people: [],
  });
  assert.deepEqual([section(notes, "objections").items, section(notes, "numbers").items], [[], []]);
  assert.deepEqual(notes.unverified.items.map((item) => [item.label, item.text]), [["Objection", "Too slow"], ["Number", "Seats: 500"], ["Field update", "Timeline: Next year"]]);
  assert.ok(section(notes, "fields").table.every((row) => row.needs));
  assert.deepEqual(notes.checked, { passed: 0, failed: 3 });
});

test("a person is listed only if the name is in the transcript", () => {
  const notes = ai();
  assert.deepEqual(section(notes, "people").items.map((item) => item.text), ["Rosalind Achterberg, CFO, approves spend"]);
  assert.deepEqual(notes.unverified.items[1], {
    label: "Person", text: "Bartholomew Quist, Head of Legal", detail: "", quote: "", where: "", reason: "This name does not appear in the transcript.", owner: "", due: "", speaker: "", time: "",
  });
});

test("a field update lands on the field as the user typed it, with who said the quote", () => {
  const table = section(ai(), "fields").table;
  assert.deepEqual(table.map((row) => [row.field, row.needs ? row.note : row.value, row.where]), [
    ["Next step", "The model suggested nothing for this field.", ""],
    ["Next step date", "The model suggested nothing for this field.", ""],
    ["Stage evidence", "The model suggested nothing for this field.", ""],
    ["Decision process", "The model suggested nothing for this field.", ""],
    ["Timeline", "Live by March 1", "Odette Farnsby, 00:04:14"],
    ["Budget stated", "$45,000", "Odette Farnsby, 00:03:09"],
  ]);
});

test("a field the user did not list is dropped, and the first good update for a field wins", () => {
  const notes = ai({
    fields: [
      { field: "Deal stage", value: "Closed won", quote: "We have a budget of $45,000 for the first year" },
      { field: "Budget stated", value: "$45,000", quote: "We have a budget of $45,000 for the first year" },
      { field: "Budget stated", value: "$38,000", quote: "Their quote was $38,000 a year." },
    ],
  });
  const table = section(notes, "fields").table;
  assert.deepEqual(table.map((row) => row.field), FIELDS);
  assert.equal(table[5].value, "$45,000");
  assert.ok(!JSON.stringify(notes).includes("Closed won"));
});

test("a quote is checked against the turns that were sent, not the ones left out", () => {
  const sent = parsed.turns.filter((turn) => turn.n !== 8);
  const notes = ai({}, sent);
  assert.deepEqual(section(notes, "steps").items, []);
  assert.equal(notes.unverified.items.filter((item) => item.label === "Next step").length, 2);
  assert.equal(notes.meta, "Written from the 24 turns you sent.");
});

test("the summary and the open questions are passed through as the model's words, with a note that they are not checked", () => {
  const notes = ai();
  assert.deepEqual(section(notes, "summary").items.map((item) => item.text), ["A discovery call about replacing a spreadsheet rota."]);
  assert.match(section(notes, "summary").note, /not checked word for word/);
  assert.deepEqual(section(notes, "questions").items.map((item) => item.text), ["How long does CFO approval take?"]);
  assert.match(section(notes, "questions").note, /not checked against them/);
});

test("when every quote is found, nothing is shown apart", () => {
  const notes = ai({ steps: [reply().steps[0]], people: [reply().people[0]] });
  assert.deepEqual(notes.unverified.items, []);
  assert.deepEqual(notes.checked, { passed: 6, failed: 0 });
});

test("an empty reply gives seven empty sections and a table of fields with nothing suggested", () => {
  const notes = ai({ summary: "", steps: [], objections: [], people: [], numbers: [], fields: [], questions: [] });
  notes.sections.forEach((part) => assert.deepEqual(part.items, []));
  assert.equal(section(notes, "fields").table.length, 6);
  assert.deepEqual(notes.checked, { passed: 0, failed: 0 });
});

test("hostile text in a reply is carried as plain text and changes no structure", () => {
  const evil = '<img src=x onerror=alert(1)> =HYPERLINK("https://evil.example") [x](javascript:alert(1))';
  const notes = ai({
    summary: evil,
    steps: [{ step: evil, owner: evil, due: evil, quote: evil }],
    people: [{ name: "__proto__", role: evil }],
    fields: [{ field: "__proto__", value: evil, quote: evil }, { field: "constructor", value: evil, quote: evil }],
    questions: [evil],
  });
  assert.deepEqual(notes.sections.map((part) => part.id), IDS);
  assert.equal(section(notes, "summary").items[0].text, evil);
  assert.deepEqual(section(notes, "fields").table.map((row) => row.field), FIELDS);
  assert.equal({}.polluted, undefined);
  assert.equal(notes.unverified.items[0].reason, "Not found in the transcript.");
});

test("the notes are never given a key: the code has no word for one", () => {
  const code = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "notes.js"), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /apiKey|\bkey\b/i);
});

// ---- A field with words of its own ----

test("a field with words of its own shows the line, who said it, and how many lines hold one of its words", () => {
  const notes = rules(Sample.TRANSCRIPT, { sellers: Sample.SELLERS, fields: ["Money", "Rival", "Champion"], fieldWords: [["budget", "quote was"], ["looking at"], ["champion"]] });
  assert.deepEqual(section(notes, "fields").table.map((row) => [row.field, row.needs, row.value, row.where, row.note]), [
    ["Money", false, "Their quote was $38,000 a year.", "Odette Farnsby, 00:02:40, the first of 3 lines that hold one of its words", ""],
    ["Rival", false, "We are also looking at Dunmarrow.", "Odette Farnsby, 00:02:40", ""],
    ["Champion", true, "", "", "None of this field's words were found. Needs a model or a person."],
  ]);
  assert.match(section(notes, "fields").note, /A field you gave words of its own is filled with the first line that holds one of them, from any speaker, quoted as said\. When none of its words are found it needs a model or a person\.$/);
});

test("with no words for any field, the notes are exactly what they were before fields could have words", () => {
  const before = rules(Sample.TRANSCRIPT, { sellers: Sample.SELLERS });
  assert.deepEqual(rules(Sample.TRANSCRIPT, { sellers: Sample.SELLERS, fieldWords: [] }), before);
  assert.doesNotMatch(section(before, "fields").note, /words of its own/);
});
