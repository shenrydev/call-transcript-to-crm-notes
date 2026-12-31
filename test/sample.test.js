// Tests that the built-in example gives the figures the README states, so
// the docs cannot drift from the code.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Transcript = require("../transcript.js");
const Dates = require("../dates.js");
const Extract = require("../extract.js");
const Notes = require("../notes.js");
const Sample = require("../sample.js");

const readme = fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf8");
const parsed = Transcript.parse(Sample.TRANSCRIPT);
const words = Extract.defaultWords();
words.lookFor = Sample.LOOK_FOR.slice();
const found = Extract.extract(parsed, { callDate: Sample.CALL_DATE, sellers: Sample.SELLERS, words, fields: Extract.defaultFields() }, Dates);
const notes = Notes.fromRules({ title: Sample.TITLE, callDate: Sample.CALL_DATE, sellers: Sample.SELLERS }, parsed, found);
const section = (id) => notes.sections.find((part) => part.id === id);

test("the example says it is made up, in its name", () => {
  assert.match(Sample.TITLE, /made-up example/);
});

test("the example is read as timestamped lines: 25 turns from 4 speakers", () => {
  assert.equal(parsed.format, "timestamped");
  assert.equal(parsed.turns.length, 25);
  assert.deepEqual(parsed.speakers, [
    { name: "Maren Solvik", turns: 10 },
    { name: "Odette Farnsby", turns: 10 },
    { name: "Kwame Lindqvist", turns: 3 },
    { name: "Ibrahim Castellane", turns: 2 },
  ]);
  assert.equal(Sample.TRANSCRIPT.length, 2230);
  assert.ok(parsed.turns.every((turn) => /^00:0\d:\d\d$/.test(turn.time)));
});

test("the two sellers in the example are speakers in it", () => {
  const names = parsed.speakers.map((speaker) => speaker.name);
  Sample.SELLERS.forEach((name) => assert.ok(names.includes(name)));
  assert.equal(found.sidesKnown, true);
});

test("the call date of the example is a Tuesday", () => {
  assert.equal(Dates.DAYS[Dates.fromCount(Dates.parseIso(Sample.CALL_DATE)).weekday], "tuesday");
});

test("the example gives 5 next steps, with the owners and due dates the README lists", () => {
  assert.deepEqual(found.steps.map((step) => [step.owner, step.time, step.due]), [
    ["Ibrahim Castellane", "00:02:05", "2026-12-18"],
    ["Odette Farnsby", "00:03:57", ""],
    ["Maren Solvik", "00:04:46", ""],
    ["Maren Solvik", "00:05:08", "2026-12-24"],
    ["Odette Farnsby", "00:05:30", "2026-12-16"],
  ]);
});

test("the example gives 3 objections, all from the buyer's side", () => {
  assert.deepEqual(found.objections.map((item) => [item.speaker, item.word]), [
    ["Kwame Lindqvist", "concern"],
    ["Odette Farnsby", "worried"],
    ["Odette Farnsby", "not sure"],
  ]);
});

test("the example lists 5 people: 4 speakers and 1 person named with a title", () => {
  assert.deepEqual(section("people").items.map((item) => item.text), [
    "Maren Solvik, speaker on the call, seller's side",
    "Odette Farnsby, speaker on the call, buyer's side",
    "Kwame Lindqvist, IT manager, speaker on the call, buyer's side",
    "Ibrahim Castellane, solutions engineer, speaker on the call, seller's side",
    "Rosalind Achterberg, CFO",
  ]);
});

test("the example gives 7 numbers, 6 dates and 1 name that was looked for", () => {
  assert.deepEqual(found.numbers.map((number) => number.text), ["14 depots", "6 hours", "85 seats", "120 seats", "$38,000", "$45,000", "$25,000"]);
  assert.deepEqual(found.dates.map((date) => date.text + " = " + date.label), [
    "by Friday = 2026-12-18",
    "end of the month = 2026-12-31",
    "March 1 = 2027-03-01",
    "by next Thursday = 2026-12-24",
    "in two weeks = 2026-12-29",
    "tomorrow = 2026-12-16",
  ]);
  assert.deepEqual(found.mentions.map((mention) => [mention.word, mention.count]), [["dunmarrow", 1]]);
});

test("the example fills 3 of the 6 fields by rule and leaves 3 for a model or a person", () => {
  assert.deepEqual(section("fields").table.map((row) => [row.field, row.needs ? row.note : row.value]), [
    ["Next step", "I will introduce you to Rosalind by email tomorrow."],
    ["Next step date", "2026-12-16"],
    ["Stage evidence", "Needs a model or a person."],
    ["Decision process", "Needs a model or a person."],
    ["Timeline", "Needs a model or a person."],
    ["Budget stated", "$45,000"],
  ]);
});

test("the example lists 2 questions whose reply put the answer off", () => {
  assert.deepEqual(found.questions.map((question) => [question.quote, question.speaker, question.reason]), [
    ["How long does her approval take?", "Maren Solvik", "The reply put the answer off."],
    ["What happens to our data if we cancel?", "Kwame Lindqvist", "The reply put the answer off."],
  ]);
});

test("the call summary of the example is left for a model or a person", () => {
  assert.equal(section("summary").needs, true);
  assert.deepEqual(section("summary").items, []);
});

test("every quote in the example notes is a piece of the example transcript", () => {
  let count = 0;
  notes.sections.forEach((part) => {
    part.items.forEach((item) => {
      if (item.quote === "") return;
      count++;
      assert.ok(Sample.TRANSCRIPT.includes(item.quote), item.quote);
    });
    (part.table || []).forEach((row) => {
      if (!row.needs) assert.ok(Sample.TRANSCRIPT.includes(row.quote), row.quote);
    });
  });
  assert.equal(count, 14);
});

test("the README table for the example states these figures", () => {
  const flat = readme.replace(/\s+/g, " ");
  assert.match(flat, /It is 2,230 characters of text in 25 turns from 4 speakers/);
  for (const row of [
    "| Call summary | Needs a model or a person |",
    "| Next steps | 5, of which 3 have a due date |",
    "| Objections and concerns | 3, all from the buyer's side |",
    "| People and roles | 5: the 4 speakers and 1 person named with a title |",
    "| Numbers with units | 7 |",
    "| Dates worked out from the call date | 6 |",
    "| Names looked for | 1 |",
    "| CRM fields filled by a rule | 3 of 6 |",
    "| Open questions | 2 |",
  ])
    assert.ok(readme.includes(row), row);
});

// ---- Talk time and the email draft ----

const Talk = require("../talk.js");
const FollowUp = require("../followup.js");

test("the README talk time table for the example states the figures the count gives", () => {
  const talk = Talk.measure(parsed.turns);
  assert.ok(readme.includes("Talk time for the example, " + talk.totalWords + " words in " + talk.totalTurns + " turns:"));
  assert.equal(talk.rows.length, 4);
  talk.rows.forEach((row) => {
    const line = "| " + [row.speaker, row.turns, row.words, row.wordShare, row.timeShare, row.longestWords + " words, at " + row.longestWhere].join(" | ") + " |";
    assert.ok(readme.includes(line), line);
  });
});

test("the README states what the email draft for the example holds", () => {
  const draft = FollowUp.fromRules(found, Sample.CALL_DATE);
  const count = draft.text.trimEnd().split("\n").length;
  assert.ok(readme.includes("| Follow-up email draft | " + draft.steps.length + " next steps and " + draft.questions.length + " open questions, in " + count + " lines |"));
  assert.ok(readme.includes("```text\n1. " + draft.steps[0] + "\n```"));
});

// ---- The field list with words, and the example timeline ----

const Timeline = require("../timeline.js");

test("the README's made-up field list gives the rows the README shows", () => {
  const typed = readme.match(/```text\n(Money: [^`]+?)\n```/)[1];
  const read = Extract.parseFieldRules(typed);
  assert.equal(read.ok, true);
  const filled = Extract.extract(parsed, { callDate: Sample.CALL_DATE, sellers: Sample.SELLERS, words, fields: read.fields, fieldWords: read.words }, Dates);
  const table = Notes.fromRules({ title: Sample.TITLE, callDate: Sample.CALL_DATE, sellers: Sample.SELLERS }, parsed, filled).sections.find((part) => part.id === "fields").table;
  assert.equal(table.length, 6);
  table.forEach((row) => {
    const line = "| " + row.field + " | " + (row.needs ? row.note : '"' + row.quote + '" (' + row.where + ")" + (row.field === "Next step" ? ", by the built-in rule" : "")) + " |";
    assert.ok(readme.includes(line), line);
  });
});

const calls = [{ title: Sample.TITLE, callDate: Sample.CALL_DATE, transcript: Sample.TRANSCRIPT }].concat(Sample.LATER_CALLS);
const records = calls.map((call) => {
  const read = Transcript.parse(call.transcript);
  const got = Extract.extract(read, { callDate: call.callDate, sellers: Sample.SELLERS, words: Extract.defaultWords(), fields: Extract.defaultFields() }, Dates);
  return Timeline.record({ title: call.title, callDate: call.callDate }, got, read.turns).record;
});

test("the two later example calls are made up and say so, are dated after the first, and are read as timestamped lines", () => {
  assert.equal(Sample.LATER_CALLS.length, 2);
  assert.deepEqual(Sample.LATER_CALLS.map((call) => call.callDate), ["2026-12-22", "2027-01-12"]);
  Sample.LATER_CALLS.forEach((call) => {
    assert.match(call.title, /\(made-up example\)$/);
    assert.ok(call.callDate > Sample.CALL_DATE);
    const read = Transcript.parse(call.transcript);
    assert.equal(read.format, "timestamped");
    read.speakers.forEach((speaker) => assert.ok(parsed.speakers.some((known) => known.name === speaker.name), speaker.name));
  });
});

test("the README states the summary and the table of the example timeline", () => {
  const timeline = Timeline.build(records);
  assert.ok(readme.includes("```text\n" + timeline.summary + "\n```"));
  timeline.calls.forEach((call) => {
    const count = (state) => call.steps.filter((step) => step.state === state).length;
    const unchecked = count("unchecked") > 0 ? count("unchecked") + ", with no key word" : count("last") + ", with no later call";
    const line = "| " + [call.callDate, call.steps.length, count("mentioned"), count("missing"), unchecked].join(" | ") + " |";
    assert.ok(readme.includes(line), line);
  });
  timeline.calls.forEach((call) => call.steps.filter((step) => step.state === "missing").forEach((step) => assert.ok(readme.includes('"' + step.quote + '" ' + step.status), step.quote)));
});

test("the README states the size of the example's saved notes file", () => {
  const text = Timeline.serialize(records[0]);
  assert.equal(text.length, 2825);
  assert.ok(readme.includes("The saved notes file of the example call is 2,825 characters and holds " + records[0].words.length + " distinct words."));
});

test("the two file shapes the README shows are files the tool accepts", () => {
  const Template = require("../template.js");
  const shown = [...readme.matchAll(/```json\n([^`]+?)\n```/g)].map((m) => m[1]);
  assert.equal(shown.length, 2);
  assert.equal(Timeline.read(shown[0]).ok, true);
  assert.deepEqual(Template.read(shown[1], Extract), { ok: true, fields: ["Sign-off", "Next step"], words: [["sign off", "approves"], []] });
});
