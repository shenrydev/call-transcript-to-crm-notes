// Tests for the CSV of the field updates and the next steps, with cells
// that a spreadsheet would run as a formula.
const test = require("node:test");
const assert = require("node:assert/strict");
const Transcript = require("../transcript.js");
const Dates = require("../dates.js");
const Extract = require("../extract.js");
const Verify = require("../verify.js");
const Notes = require("../notes.js");
const Csv = require("../csv.js");
const Sample = require("../sample.js");

const parsed = Transcript.parse(Sample.TRANSCRIPT);
const input = { title: Sample.TITLE, callDate: Sample.CALL_DATE, sellers: Sample.SELLERS };
function rulesNotes(text, options) {
  const read = Transcript.parse(text);
  const opts = Object.assign({ callDate: "2026-12-15", sellers: [], words: Extract.defaultWords(), fields: Extract.defaultFields() }, options || {});
  return Notes.fromRules({ title: "", callDate: opts.callDate, sellers: opts.sellers }, read, Extract.extract(read, opts, Dates));
}
const example = rulesNotes(Sample.TRANSCRIPT, { sellers: Sample.SELLERS });

// A small reader for the CSV this tool writes, so the tests check cells, not text.
function readCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push(cell), (cell = "");
    else if (c === "\r" && text[i + 1] === "\n") row.push(cell), rows.push(row), (row = []), (cell = ""), i++;
    else cell += c;
  }
  if (cell !== "" || row.length > 0) row.push(cell), rows.push(row);
  return rows;
}

for (const [value, expected] of [
  ["=1+1", "'=1+1"],
  ["+1+1", "'+1+1"],
  ["-1+1", "'-1+1"],
  ["@SUM(A1)", "'@SUM(A1)"],
  ['=HYPERLINK("https://evil.example","x")', '\'=HYPERLINK("https://evil.example","x")'],
  ["=cmd|' /C calc'!A0", "'=cmd|' /C calc'!A0"],
  ["  =1+1", "'=1+1"],
  ["\t=1+1", "'=1+1"],
  ["\r\n=1+1", "'=1+1"],
  ["\u0000=1+1", "'=1+1"],
  ["plain text", "plain text"],
  ["2026-12-18", "2026-12-18"],
  ["$45,000", "$45,000"],
  ["I'll send it", "I'll send it"],
  ["a = b", "a = b"],
  ["", ""],
]) {
  test(`the cell ${JSON.stringify(value)} is written as ${JSON.stringify(expected)}`, () => {
    assert.equal(Csv.safeCell(value), expected);
  });
}

test("numbers and missing values are written as text too", () => {
  assert.deepEqual([Csv.safeCell(-5), Csv.safeCell(12), Csv.safeCell(null), Csv.safeCell(undefined)], ["'-5", "12", "", ""]);
});

test("a cell with a comma, a quote mark or a line break is quoted, and line breaks become spaces", () => {
  assert.equal(Csv.serialize([["a,b", 'say "hi"', "one\ntwo"]]), '"a,b","say ""hi""",one two');
});

test("rows end with CRLF and the file ends with one", () => {
  const text = Csv.build(example);
  assert.ok(text.endsWith("\r\n"));
  assert.equal(text.split("\r\n").length, readCsv(text).length + 1);
  assert.doesNotMatch(text.replace(/\r\n/g, ""), /[\r\n]/);
});

test("the header names the nine columns", () => {
  assert.deepEqual(readCsv(Csv.build(example))[0], ["Type", "Field or step", "Suggested value", "Owner", "Due", "Supporting quote", "Speaker", "Timestamp", "Basis"]);
});

test("the example gives 5 next steps and the 3 fields a rule could fill", () => {
  const rows = readCsv(Csv.build(example)).slice(1);
  assert.deepEqual(rows.map((row) => row[0]), ["Next step", "Next step", "Next step", "Next step", "Next step", "Field update", "Field update", "Field update"]);
  assert.deepEqual(rows[0], ["Next step", "I'll send the integration guide and a sample export by Friday.", "", "Ibrahim Castellane", "2026-12-18", "I'll send the integration guide and a sample export by Friday.", "Ibrahim Castellane", "00:02:05", "Rule match, quoted from the transcript"]);
  assert.deepEqual(rows[7].slice(0, 3), ["Field update", "Budget stated", "$45,000"]);
  assert.deepEqual(rows[7].slice(6, 8), ["Odette Farnsby", "00:03:09"]);
  rows.forEach((row) => assert.equal(row.length, 9));
});

test("a field with no suggested value is left out of the CSV", () => {
  const text = Csv.build(example);
  assert.doesNotMatch(text, /Stage evidence|Decision process|Timeline|Needs a model/);
});

test("with nothing pasted the CSV is the header alone", () => {
  assert.equal(Csv.build(rulesNotes("")), Csv.HEADER.join(",") + "\r\n");
  assert.equal(Csv.build(null), Csv.HEADER.join(",") + "\r\n");
});

test("a formula said on a call is neutralized in every cell it reaches", () => {
  const line = '=HYPERLINK("https://evil.example","pay") I\'ll send it tomorrow, with a budget of $5.';
  const notes = rulesNotes("=CMD: " + line + "\n@Evil Name: +1 we will pay -2 by Friday.", {});
  const rows = readCsv(Csv.build(notes)).slice(1);
  assert.ok(rows.length >= 3);
  rows.forEach((row) => row.forEach((cell) => assert.doesNotMatch(cell, /^[=+\-@\t\r]/, cell)));
  assert.ok(rows.some((row) => row[1].startsWith("'=CMD: =HYPERLINK(")));
});

const MADE_UP = "We will sign the order form before the holidays.";
const aiNotes = Notes.fromAi(
  input,
  {
    summary: "=1+1",
    steps: [
      { step: "=SUM(1,2) Send the guide", owner: "@Ibrahim", due: "+2026-12-18", quote: "I'll send the integration guide and a sample export by Friday." },
      { step: "Sign the order form", owner: "Odette Farnsby", due: "", quote: MADE_UP },
    ],
    objections: [{ objection: "Price", quote: "honestly I'm worried that is too expensive once training is added" }],
    people: [],
    numbers: [],
    fields: [
      { field: "Budget stated", value: "-45000", quote: "We have a budget of $45,000 for the first year" },
      { field: "Timeline", value: "Before the holidays", quote: MADE_UP },
    ],
    questions: ["=1+1"],
  },
  parsed.turns,
  Verify,
  Extract.defaultFields()
);

test("for AI notes the CSV holds only lines whose quote was found, with who said them", () => {
  const rows = readCsv(Csv.build(aiNotes)).slice(1);
  assert.deepEqual(rows, [
    ["Next step", "'=SUM(1,2) Send the guide", "", "'@Ibrahim", "'+2026-12-18", "I'll send the integration guide and a sample export by Friday.", "Ibrahim Castellane", "00:02:05", "Model, quote found in the transcript"],
    ["Field update", "Budget stated", "'-45000", "", "", "We have a budget of $45,000 for the first year", "Odette Farnsby", "00:03:09", "Model, quote found in the transcript"],
  ]);
});

test("a line with a made-up quote never reaches the CSV", () => {
  const text = Csv.build(aiNotes);
  assert.ok(!text.includes(MADE_UP));
  assert.ok(!text.includes("Sign the order form"));
  assert.ok(!text.includes("Before the holidays"));
});

test("the file name is fixed, and the code has no word for a key", () => {
  assert.equal(Csv.FILE_NAME, "call-transcript-to-crm-notes.csv");
  const code = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "csv.js"), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /apiKey|\bkey\b/i);
});

test("a very long cell is cut", () => {
  assert.equal(Csv.safeCell("a".repeat(5000)).length, 1000);
});

// ---- The talk time table ----

const Talk = require("../talk.js");
const withTalk = (notes, turns) => Object.assign({}, notes, { talk: Talk.measure(turns) });

test("notes made without the talk time count give the same CSV as before", () => {
  const text = Csv.build(example);
  assert.ok(!text.includes("Talk time"));
  assert.ok(Csv.build(withTalk(example, parsed.turns)).startsWith(text));
});

test("the talk time table is written below the rest, after an empty row, under its own header", () => {
  const before = readCsv(Csv.build(example));
  const rows = readCsv(Csv.build(withTalk(example, parsed.turns)));
  assert.deepEqual(rows.slice(0, before.length), before);
  assert.deepEqual(rows.slice(before.length), [
    [""],
    ["Talk time by speaker", "Turns", "Words", "Share of words", "Share of time", "Longest turn in words", "Longest turn at", "Basis"],
    ["Maren Solvik", "10", "104", "36.4%", "24.4%", "25", "00:05:08", "Counted from the transcript"],
    ["Odette Farnsby", "10", "131", "45.8%", "56.0%", "24", "00:00:38", "Counted from the transcript"],
    ["Kwame Lindqvist", "3", "32", "11.2%", "10.4%", "19", "00:01:40", "Counted from the transcript"],
    ["Ibrahim Castellane", "2", "19", "6.6%", "9.2%", "12", "00:02:05", "Counted from the transcript"],
  ]);
});

test("with no timestamps the share of time cell is empty", () => {
  const text = "Ann Roe: one two three\nBo Lim: I'll send";
  const rows = readCsv(Csv.build(withTalk(rulesNotes(text), Transcript.parse(text).turns)));
  assert.deepEqual(rows.slice(-2), [
    ["Ann Roe", "1", "3", "60.0%", "", "3", "turn 1", "Counted from the transcript"],
    ["Bo Lim", "1", "2", "40.0%", "", "2", "turn 2", "Counted from the transcript"],
  ]);
});

test("with no speaker names, or nothing pasted, no talk time table is written", () => {
  const plain = "some plain words\nand i will send more";
  assert.ok(!Csv.build(withTalk(rulesNotes(plain), Transcript.parse(plain).turns)).includes("Talk time"));
  assert.equal(Csv.build(withTalk(rulesNotes(""), [])), Csv.HEADER.join(",") + "\r\n");
});

test("a speaker name that starts like a formula is neutralized in the talk time table", () => {
  const turns = [{ n: 1, speaker: '=HYPERLINK("https://evil.example","x")', time: "@SUM(A1)", text: "a b" }, { n: 2, speaker: "+cmd|' /C calc'!A0", time: "", text: "c" }, { n: 3, speaker: "-2+3", time: "", text: "d" }];
  const rows = readCsv(Csv.build(withTalk(rulesNotes("Ann Roe: hello"), turns))).slice(-3);
  assert.deepEqual(rows.map((row) => row[0]), ['\'=HYPERLINK("https://evil.example","x")', "'+cmd|' /C calc'!A0", "'-2+3"]);
  assert.equal(rows[0][6], "'@SUM(A1)");
  rows.forEach((row) => row.forEach((cell) => assert.doesNotMatch(cell, /^[=+\-@]/)));
});

test("the email draft is never written to the CSV", () => {
  const FollowUp = require("../followup.js");
  const read = Transcript.parse(Sample.TRANSCRIPT);
  const extraction = Extract.extract(read, { callDate: Sample.CALL_DATE, sellers: Sample.SELLERS, words: Extract.defaultWords(), fields: Extract.defaultFields() }, Dates);
  const text = Csv.build(Object.assign(withTalk(example, parsed.turns), { followUp: FollowUp.fromRules(extraction, Sample.CALL_DATE) }));
  for (const words of ["Subject:", "Hello [Name]", "Best regards", "Asked by", "Said on the call"]) assert.ok(!text.includes(words), words);
});
