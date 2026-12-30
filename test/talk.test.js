// Tests for the talk time count: each speaker's turns, words, share of the
// words, longest turn and, with timestamps, share of the time.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Transcript = require("../transcript.js");
const Talk = require("../talk.js");
const Sample = require("../sample.js");

const lines = (...parts) => parts.join("\n");
const measure = (text) => Talk.measure(Transcript.parse(text).turns);
const brief = (talk) => talk.rows.map((row) => [row.speaker, row.turns, row.words, row.wordShare, row.timeShare, row.longestWords, row.longestWhere]);
const total = (values) => Math.round(values.reduce((sum, value) => sum + Number(value.replace("%", "")), 0) * 10) / 10;

// ---- The example ----

test("the example gives the figures the README states", () => {
  const talk = measure(Sample.TRANSCRIPT);
  assert.equal(talk.title, "Talk time by speaker");
  assert.equal(talk.totalTurns, 25);
  assert.equal(talk.totalWords, 286);
  assert.equal(talk.named, true);
  assert.equal(talk.timed, true);
  assert.deepEqual(brief(talk), [
    ["Maren Solvik", 10, 104, "36.4%", "24.4%", 25, "00:05:08"],
    ["Odette Farnsby", 10, 131, "45.8%", "56.0%", 24, "00:00:38"],
    ["Kwame Lindqvist", 3, 32, "11.2%", "10.4%", 19, "00:01:40"],
    ["Ibrahim Castellane", 2, 19, "6.6%", "9.2%", 12, "00:02:05"],
  ]);
  assert.equal(total(talk.rows.map((row) => row.wordShare)), 100);
  assert.equal(total(talk.rows.map((row) => row.timeShare)), 100);
});

// ---- Words ----

for (const [text, count] of [
  ["one two three", 3],
  ["  spaced   out\twords\nhere ", 4],
  ["I'll send the guide.", 4],
  ["well - yes ... no !", 3],
  ["$45,000 and 85 seats", 4],
  ["caf\u00e9 \u00fcber na\u00efve", 3],
  ["\u65e5\u672c\u8a9e \u4e2d\u6587", 2],
  ["--- ... !!!", 0],
  ["", 0],
  [null, 0],
  [undefined, 0],
  [42, 1],
]) {
  test(`${JSON.stringify(text)} holds ${count} words`, () => {
    assert.equal(Talk.countWords(text), count);
  });
}

test("shares of words are each speaker's words over all the words, to one decimal place", () => {
  const talk = measure(lines("Ann Roe: one two three", "Bo Lim: four", "Ann Roe: five six", "Cy Day: seven eight nine ten"));
  assert.deepEqual(brief(talk), [
    ["Ann Roe", 2, 5, "50.0%", "", 3, "turn 1"],
    ["Bo Lim", 1, 1, "10.0%", "", 1, "turn 2"],
    ["Cy Day", 1, 4, "40.0%", "", 4, "turn 4"],
  ]);
  assert.equal(talk.totalWords, 10);
});

test("the longest turn is the one with the most words, and the first of two that tie", () => {
  const talk = measure(lines("[00:01] Ann Roe: a b", "[00:02] Bo Lim: c", "[00:03] Ann Roe: d e f", "[00:04] Bo Lim: g", "[00:05] Ann Roe: h i j"));
  assert.deepEqual(talk.rows.map((row) => [row.longestWords, row.longestWhere]), [[3, "00:03"], [1, "00:02"]]);
});

test("the same speaker written with other capitals is one speaker", () => {
  const talk = Talk.measure([{ n: 1, speaker: "Ann Roe", time: "", text: "a b" }, { n: 2, speaker: "ANN ROE", time: "", text: "c" }]);
  assert.deepEqual(brief(talk), [["Ann Roe", 2, 3, "100.0%", "", 2, "turn 1"]]);
});

// ---- Time ----

test("each turn runs from its start to the start of the next, and the last turn is left out", () => {
  const talk = measure(lines("[00:00:00] Ann Roe: hello there", "[00:00:30] Bo Lim: hi", "[00:01:30] Ann Roe: a long last turn that has no end time"));
  // Ann 30 seconds, Bo 60 seconds, and the last turn counts for nothing.
  assert.equal(talk.timed, true);
  assert.deepEqual(talk.rows.map((row) => [row.speaker, row.timeShare]), [["Ann Roe", "33.3%"], ["Bo Lim", "66.7%"]]);
  assert.equal(talk.timeNote, Talk.TIME_METHOD);
  assert.match(talk.timeNote, /each turn runs from its own start to the start of the next turn/);
  assert.match(talk.timeNote, /The last turn has no end time, so it is left out of the time shares\./);
});

test("times in minutes and seconds, in hours, and across the hour give the same kind of share", () => {
  assert.deepEqual(measure(lines("[59:30] Ann Roe: a", "[1:00:30] Bo Lim: b", "[1:03:30] Ann Roe: c")).rows.map((row) => row.timeShare), ["25.0%", "75.0%"]);
  assert.deepEqual(measure(lines("[00:10] Ann Roe: a", "[00:20] Bo Lim: b", "[00:50] Ann Roe: c")).rows.map((row) => row.timeShare), ["25.0%", "75.0%"]);
});

test("twelve-hour times are read across noon", () => {
  const talk = measure(lines("11:50 AM Ann Roe: a", "11:55 AM Bo Lim: b", "12:10 PM Ann Roe: c", "12:15 PM Bo Lim: d", "1:00 PM Ann Roe: e"));
  // Ann 5 + 5 minutes, Bo 15 + 45 minutes, of 70.
  assert.deepEqual(talk.rows.map((row) => row.timeShare), ["14.3%", "85.7%"]);
  assert.equal(talk.timed, true);
});

test("twelve o'clock is read as noon with PM and as midnight with AM", () => {
  const talk = measure(lines("12:00 AM Ann Roe: a", "12:30 AM Bo Lim: b", "1:30 AM Ann Roe: c"));
  assert.deepEqual(talk.rows.map((row) => row.timeShare), ["33.3%", "66.7%"]);
});

test("caption files are timed from the start of each cue", () => {
  const talk = measure(lines("WEBVTT", "", "00:00:00.000 --> 00:00:04.000", "<v Ann Roe>Hello there.</v>", "", "00:00:10.000 --> 00:00:12.000", "<v Bo Lim>Hi.</v>", "", "00:00:40.000 --> 00:00:42.000", "<v Ann Roe>Bye.</v>"));
  assert.deepEqual(talk.rows.map((row) => [row.speaker, row.timeShare]), [["Ann Roe", "25.0%"], ["Bo Lim", "75.0%"]]);
});

for (const [name, text, reason] of [
  ["no timestamps", lines("Ann Roe: a", "Bo Lim: b"), "none"],
  ["a timestamp on only some turns", lines("[00:01] Ann Roe: a", "Bo Lim: b", "[00:09] Ann Roe: c"), "some"],
  ["one turn", "[00:01] Ann Roe: a", "one"],
  ["timestamps that go backwards", lines("[00:10] Ann Roe: a", "[00:05] Bo Lim: b", "[00:20] Ann Roe: c"), "order"],
  ["a clock that passes midnight", lines("11:50 PM Ann Roe: a", "12:05 AM Bo Lim: b"), "order"],
  ["every timestamp the same", lines("[00:10] Ann Roe: a", "[00:10] Bo Lim: b"), "flat"],
]) {
  test(`with ${name}, no share of time is shown and the reason is given`, () => {
    const talk = measure(text);
    assert.equal(talk.timed, false);
    assert.equal(talk.timeNote, Talk.NO_TIME[reason]);
    assert.match(talk.timeNote, /^Share of time is not shown, because /);
    talk.rows.forEach((row) => assert.equal(row.timeShare, ""));
    // The words are still counted.
    assert.ok(talk.rows.length > 0 && talk.rows.every((row) => row.wordShare !== ""));
  });
}

test("a timestamp of the wrong shape is not read as a time", () => {
  for (const value of ["", "12", "12:3", "1234:00", "12:34:5", "10:02 XM", "10:02AM", " 10:02", "10:02 AM ", "aa:bb", null, undefined, 1234, {}]) assert.equal(Talk.readTime(value), null, JSON.stringify(value));
  assert.deepEqual(Talk.readTime("10:02 AM"), { first: 10, second: 2, third: null, half: "AM" });
  assert.deepEqual(Talk.readTime("01:02:03"), { first: 1, second: 2, third: 3, half: "" });
});

// ---- Who is listed ----

test("a transcript with no speaker names has no rows and says why", () => {
  const talk = measure(lines("first line of plain text", "second line"));
  assert.equal(talk.named, false);
  assert.deepEqual(talk.rows, []);
  assert.equal(talk.note, Talk.NO_NAMES);
  assert.equal(talk.totalWords, 7);
});

test("nothing pasted gives an empty count", () => {
  for (const value of [[], null, undefined, "text", 42, {}]) {
    const talk = Talk.measure(value);
    assert.equal(talk.empty, true);
    assert.deepEqual(talk.rows, []);
    assert.equal(talk.totalWords, 0);
  }
});

test("turns with no name are counted together as an unknown speaker, listed last", () => {
  const talk = measure(lines("some words before anyone is named", "Ann Roe: a b c", "Bo Lim: d"));
  assert.deepEqual(talk.rows.map((row) => [row.speaker, row.turns, row.words]), [["Ann Roe", 1, 3], ["Bo Lim", 1, 1], ["Unknown speaker", 1, 6]]);
});

test("speakers past the cap are counted together in one row", () => {
  const turns = [];
  for (let i = 1; i <= 15; i++) turns.push({ n: i, speaker: "Speaker " + i, time: "", text: "one two" });
  const talk = Talk.measure(turns);
  assert.equal(Talk.LIMITS.speakers, 12);
  assert.equal(talk.rows.length, 13);
  assert.deepEqual([talk.rows[12].speaker, talk.rows[12].turns, talk.rows[12].words, talk.rows[12].wordShare], ["Other speakers", 3, 6, "20.0%"]);
  // Twelve shares of 6.7% and one of 20.0%: each is rounded, so they need not add up to 100, and the note says so.
  assert.equal(total(talk.rows.map((row) => row.wordShare)), 100.4);
  assert.match(talk.note, /Each share is rounded to one decimal place, so the shares may not add up to exactly 100%\./);
});

test("turns of the wrong kind are skipped or read as empty and do not throw", () => {
  const talk = Talk.measure([null, 4, "x", {}, { speaker: "Ann Roe", text: null, time: 5 }, { speaker: ["x"], text: "a b" }, { n: 7, speaker: "Ann Roe", time: "00:01", text: "c d e" }]);
  assert.equal(talk.totalTurns, 4);
  assert.deepEqual(talk.rows.map((row) => [row.speaker, row.turns, row.words]), [["Ann Roe", 2, 3], ["Unknown speaker", 2, 2]]);
});

test("names such as __proto__ and constructor are just names", () => {
  const talk = Talk.measure([{ n: 1, speaker: "__proto__", time: "", text: "a b" }, { n: 2, speaker: "constructor", time: "", text: "c" }, { n: 3, speaker: "__proto__", time: "", text: "d" }]);
  assert.deepEqual(talk.rows.map((row) => [row.speaker, row.turns, row.words]), [["__proto__", 2, 3], ["constructor", 1, 1]]);
});

test("a turn with no words at all gives no share that is not a number", () => {
  const talk = Talk.measure([{ n: 1, speaker: "Ann Roe", time: "", text: "..." }]);
  assert.deepEqual(brief(talk), [["Ann Roe", 1, 0, "", "", 0, "turn 1"]]);
});

test("a hostile speaker name is kept as the text it is", () => {
  const name = '=HYPERLINK("https://evil.example")<script>';
  assert.equal(Talk.measure([{ n: 1, speaker: name, time: "", text: "a" }]).rows[0].speaker, name);
});

test("the longest transcript the page reads is counted without delay", () => {
  const turns = [];
  for (let i = 1; i <= 2000; i++) turns.push({ n: i, speaker: "Speaker " + (i % 7), time: "", text: "word ".repeat(20) });
  const started = Date.now();
  const talk = Talk.measure(turns);
  assert.ok(Date.now() - started < 3000);
  assert.equal(talk.totalWords, 40000);
});

// ---- What it must never do ----

test("the count makes no judgement: no word says what share is good, too much or too little", () => {
  const talk = measure(Sample.TRANSCRIPT);
  const said = [talk.title, talk.note, talk.timeNote, Talk.NO_NAMES].concat(Object.keys(Talk.NO_TIME).map((name) => Talk.NO_TIME[name])).join(" ");
  assert.doesNotMatch(said, /too much|too little|too long|should|ideal|recommend|benchmark|best practice|healthy|dominat|balanced|target|aim for|rule of thumb|on average|typical/i);
  assert.match(said, /These are counts, not a judgement: nothing here says what share is good\./);
});

test("the module has no network, page, clock or random code, and no number that stands for a good share", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "talk.js"), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /\bfetch\b|XMLHttpRequest|\bdocument\b|\bwindow\b|\bnavigator\b|Date\.now|new Date|Math\.random|localStorage|RegExp\(/);
  assert.doesNotMatch(code, /\b(?:43|57|60|40|46|54)\b\s*%|benchmark|ideal/i);
});
