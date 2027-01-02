// Tests for reading a pasted transcript into speaker turns.
const test = require("node:test");
const assert = require("node:assert/strict");
const Transcript = require("../transcript.js");

const lines = (...parts) => parts.join("\n");
const brief = (parsed) => parsed.turns.map((turn) => [turn.n, turn.speaker, turn.time, turn.text]);

// ---- "Speaker: text" lines ----

test("Speaker: text lines become one turn each", () => {
  const parsed = Transcript.parse(lines("Dana Whitlock: Thanks for joining.", "Omar Vance: Happy to be here."));
  assert.equal(parsed.format, "speaker");
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "", "Thanks for joining."],
    [2, "Omar Vance", "", "Happy to be here."],
  ]);
});

test("a line with no name continues the turn above it", () => {
  const parsed = Transcript.parse(lines("Dana Whitlock: First part,", "and the second part.", "", "Omar Vance: Reply."));
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "", "First part, and the second part."],
    [2, "Omar Vance", "", "Reply."],
  ]);
});

test("a name on its own line takes its text from the lines below", () => {
  const parsed = Transcript.parse(lines("Dana Whitlock:", "Thanks for joining.", "Omar Vance:", "Happy to."));
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "", "Thanks for joining."],
    [2, "Omar Vance", "", "Happy to."],
  ]);
});

test("text before the first name is kept as a turn with no speaker", () => {
  const parsed = Transcript.parse(lines("recording started", "Dana Whitlock: Hello."));
  assert.deepEqual(brief(parsed), [
    [1, "", "", "recording started"],
    [2, "Dana Whitlock", "", "Hello."],
  ]);
});

for (const name of ["Speaker 1", "REP", "Dana (Seller)", "Dr. Amara O'Neil", "Jean-Luc Marchetti", "Zoë Ångström"]) {
  test(`"${name}" is read as a speaker name`, () => {
    const parsed = Transcript.parse(name + ": Hello there.");
    assert.equal(parsed.turns[0].speaker, name);
    assert.equal(parsed.turns[0].text, "Hello there.");
  });
}

for (const line of ["here is the thing: we need more seats", "see https://vendor.example/page for more", "we meet at 3:30 tomorrow", "One thing we said: nothing"]) {
  test(`"${line}" is not read as a speaker line`, () => {
    const parsed = Transcript.parse(lines("Dana Whitlock: Start.", line));
    assert.equal(parsed.turns.length, 1);
    assert.equal(parsed.turns[0].text, "Start. " + line);
  });
}

test("a capitalized word and a colon is read as a speaker, which the page lists as a limit", () => {
  const parsed = Transcript.parse(lines("Dana Whitlock: Start.", "Note: call back"));
  assert.deepEqual(parsed.speakers.map((speaker) => speaker.name), ["Dana Whitlock", "Note"]);
});

test("speakers are listed in the order they first speak, with a count of turns", () => {
  const parsed = Transcript.parse(lines("B Person: one", "A Person: two", "B Person: three", "b person: four"));
  assert.deepEqual(parsed.speakers, [
    { name: "B Person", turns: 2 },
    { name: "A Person", turns: 1 },
  ]);
});

// ---- Lines with a timestamp ----

for (const [line, time] of [
  ["[00:12:34] Dana Whitlock: We can start.", "00:12:34"],
  ["00:12:34 Dana Whitlock: We can start.", "00:12:34"],
  ["(12:34) Dana Whitlock: We can start.", "12:34"],
  ["[1:02:03] - Dana Whitlock: We can start.", "01:02:03"],
  ["[00:12:34.500] Dana Whitlock: We can start.", "00:12:34"],
  ["Dana Whitlock (00:12:34): We can start.", "00:12:34"],
  ["Dana Whitlock [12:34]: We can start.", "12:34"],
  ["Dana Whitlock [12:34] We can start.", "12:34"],
]) {
  test(`"${line}" gives the speaker, the time ${time} and the text`, () => {
    const parsed = Transcript.parse(line);
    assert.equal(parsed.format, "timestamped");
    assert.deepEqual(brief(parsed), [[1, "Dana Whitlock", time, "We can start."]]);
  });
}

test("a name and a time on one line take the text from the lines below", () => {
  const parsed = Transcript.parse(lines("Dana Whitlock  00:05", "Thanks for joining.", "Glad you could make it.", "", "Omar Vance  00:19", "Happy to."));
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "00:05", "Thanks for joining. Glad you could make it."],
    [2, "Omar Vance", "00:19", "Happy to."],
  ]);
});

test("a bracketed time with no name is a turn with no speaker", () => {
  const parsed = Transcript.parse("[00:01:00] someone coughs");
  assert.deepEqual(brief(parsed), [[1, "", "00:01:00", "someone coughs"]]);
  assert.equal(parsed.format, "timestamped");
  assert.deepEqual(parsed.speakers, []);
});

// ---- Twelve-hour clock times ----

for (const [line, time] of [
  ["10:02 AM Dana Lee: hi there", "10:02 AM"],
  ["[10:02 AM] Dana Lee: hi there", "10:02 AM"],
  ["(9:05 pm) Dana Lee: hi there", "09:05 PM"],
  ["[10:02:33 PM] - Dana Lee: hi there", "10:02:33 PM"],
  ["10:02AM Dana Lee: hi there", "10:02 AM"],
  ["10:02 a.m. Dana Lee: hi there", "10:02 AM"],
  ["[10:02 P.M.] Dana Lee: hi there", "10:02 PM"],
  ["Dana Lee (10:02 AM): hi there", "10:02 AM"],
  ["Dana Lee [10:02 pm] hi there", "10:02 PM"],
]) {
  test(`"${line}" keeps the half of the day with the time and out of the name`, () => {
    const parsed = Transcript.parse(line);
    assert.equal(parsed.format, "timestamped");
    assert.deepEqual(brief(parsed), [[1, "Dana Lee", time, "hi there"]]);
    assert.deepEqual(parsed.speakers, [{ name: "Dana Lee", turns: 1 }]);
  });
}

test("a name and a twelve-hour time on one line take the text from the lines below", () => {
  const parsed = Transcript.parse(lines("Dana Lee 10:02 AM", "hi there", "", "Omar Vance  10:03 AM", "hello"));
  assert.equal(parsed.format, "timestamped");
  assert.deepEqual(brief(parsed), [
    [1, "Dana Lee", "10:02 AM", "hi there"],
    [2, "Omar Vance", "10:03 AM", "hello"],
  ]);
});

test("a bracketed twelve-hour time with no name is a turn with no speaker", () => {
  assert.deepEqual(brief(Transcript.parse("[10:02 AM] someone coughs")), [[1, "", "10:02 AM", "someone coughs"]]);
});

test("a first name that only looks like a half of the day stays a name", () => {
  assert.deepEqual(brief(Transcript.parse("10:02 Pam Lee: hi there")), [[1, "Pam Lee", "10:02", "hi there"]]);
  assert.deepEqual(brief(Transcript.parse("10:02 Am Lee: hi there")), [[1, "Am Lee", "10:02", "hi there"]]);
  assert.deepEqual(brief(Transcript.parse("10:02 Amy: hi there")), [[1, "Amy", "10:02", "hi there"]]);
  assert.deepEqual(brief(Transcript.parse("10:02 PMO Lead: hi there")), [[1, "PMO Lead", "10:02", "hi there"]]);
});

// ---- WebVTT ----

const VTT = lines(
  "WEBVTT",
  "",
  "NOTE made by a recorder",
  "",
  "1",
  "00:00:05.000 --> 00:00:09.000",
  "<v Dana Whitlock>Thanks for making time.</v>",
  "",
  "2",
  "00:00:09.500 --> 00:00:12.000 align:start",
  "<v Dana Whitlock>I will send the <i>deck</i> today.</v>",
  "",
  "00:00:14.000 --> 00:00:16.000",
  "<v Omar Vance>Sounds good.</v>"
);

test("a WebVTT file is read by its cues, with the speaker from the voice tag", () => {
  const parsed = Transcript.parse(VTT);
  assert.equal(parsed.format, "vtt");
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "00:00:05", "Thanks for making time. I will send the deck today."],
    [2, "Omar Vance", "00:00:14", "Sounds good."],
  ]);
});

test("WebVTT cues with a short clock and a Name: label are read too", () => {
  const parsed = Transcript.parse(lines("WEBVTT", "", "00:05.000 --> 00:09.000", "Dana Whitlock: Hello.", "", "01:10.000 --> 01:12.000", "Omar Vance: Hi."));
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "00:05", "Hello."],
    [2, "Omar Vance", "01:10", "Hi."],
  ]);
});

test("markup inside a cue is dropped, so it is not part of what was said", () => {
  const parsed = Transcript.parse(lines("WEBVTT", "", "00:00:01.000 --> 00:00:02.000", "<v Dana Whitlock><c.loud>We <00:00:01.500>agree</c>.</v>"));
  assert.equal(parsed.turns[0].text, "We agree.");
});

test("a byte order mark before WEBVTT does not hide the format", () => {
  assert.equal(Transcript.parse("\ufeff" + VTT).format, "vtt");
});

// ---- SRT ----

const SRT = lines(
  "1",
  "00:00:05,000 --> 00:00:09,000",
  "Dana Whitlock: Thanks for making time.",
  "",
  "2",
  "00:00:09,500 --> 00:00:12,000",
  "Dana Whitlock: I will send the deck",
  "by Friday.",
  "",
  "3",
  "00:00:14,000 --> 00:00:16,000",
  "Omar Vance: Sounds good."
);

test("an SRT file is read by its cues, and the cue numbers are not text", () => {
  const parsed = Transcript.parse(SRT);
  assert.equal(parsed.format, "srt");
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "00:00:05", "Thanks for making time. I will send the deck by Friday."],
    [2, "Omar Vance", "00:00:14", "Sounds good."],
  ]);
});

test("an SRT file with no blank lines between cues still drops the cue numbers", () => {
  const parsed = Transcript.parse(lines("1", "00:00:05,000 --> 00:00:09,000", "Dana Whitlock: One.", "2", "00:00:10,000 --> 00:00:12,000", "Omar Vance: Two."));
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "00:00:05", "One."],
    [2, "Omar Vance", "00:00:10", "Two."],
  ]);
});

test("a cue with no speaker name is its own turn and takes no name from the cue above", () => {
  const parsed = Transcript.parse(lines("1", "00:00:05,000 --> 00:00:09,000", "Dana Whitlock: One.", "", "2", "00:00:10,000 --> 00:00:12,000", "and two."));
  assert.deepEqual(brief(parsed), [
    [1, "Dana Whitlock", "00:00:05", "One."],
    [2, "", "00:00:10", "and two."],
  ]);
});

test("cues from one speaker stop joining once the turn is long", () => {
  const cue = (n) => lines(String(n), "00:00:0" + n + ",000 --> 00:00:0" + n + ",900", "Dana Whitlock: " + "word ".repeat(60).trim());
  const parsed = Transcript.parse([1, 2, 3, 4].map(cue).join("\n\n"));
  assert.equal(parsed.turns.length, 2);
  assert.ok(parsed.turns[0].text.length <= Transcript.LIMITS.mergeChars);
  assert.equal(parsed.turns[1].time, "00:00:04");
});

test("SRT position codes are dropped", () => {
  const parsed = Transcript.parse(lines("1", "00:00:05,000 --> 00:00:09,000", "{\\an8}Dana Whitlock: Up top."));
  assert.deepEqual(brief(parsed), [[1, "Dana Whitlock", "00:00:05", "Up top."]]);
});

// ---- Plain text ----

test("text with no names and no times is plain: each line is a turn", () => {
  const parsed = Transcript.parse(lines("we talked about seats", "", "they will call back"));
  assert.equal(parsed.format, "plain");
  assert.deepEqual(brief(parsed), [
    [1, "", "", "we talked about seats"],
    [2, "", "", "they will call back"],
  ]);
  assert.deepEqual(parsed.speakers, []);
});

for (const value of ["", "   \n\n  ", null, undefined]) {
  test(`${JSON.stringify(value)} gives no turns`, () => {
    const parsed = Transcript.parse(value);
    assert.equal(parsed.format, "empty");
    assert.deepEqual(parsed.turns, []);
    assert.equal(parsed.cut, false);
  });
}

for (const value of [42, {}, [], true]) {
  test(`a value of the wrong kind (${JSON.stringify(value)}) does not throw`, () => {
    assert.doesNotThrow(() => Transcript.parse(value));
  });
}

// ---- Line endings, caps and odd input ----

test("Windows and old Mac line endings read the same as Unix ones", () => {
  const unix = Transcript.parse("Dana Whitlock: One.\nOmar Vance: Two.");
  assert.deepEqual(Transcript.parse("Dana Whitlock: One.\r\nOmar Vance: Two.").turns, unix.turns);
  assert.deepEqual(Transcript.parse("Dana Whitlock: One.\rOmar Vance: Two.").turns, unix.turns);
});

test("control characters and invisible marks become spaces", () => {
  const parsed = Transcript.parse("Dana Whitlock: One\u0000\u200btwo\u202ethree.");
  assert.equal(parsed.turns[0].text, "One two three.");
});

test("a transcript over the cap is cut and says so", () => {
  const parsed = Transcript.parse("Dana Whitlock: " + "a".repeat(Transcript.LIMITS.chars + 500));
  assert.equal(parsed.cut, true);
  assert.equal(parsed.chars, Transcript.LIMITS.chars);
  assert.equal(parsed.turns[0].text.length, Transcript.LIMITS.chars - "Dana Whitlock: ".length);
});

test("the cut never splits a character in two", () => {
  const parsed = Transcript.parse("a".repeat(Transcript.LIMITS.chars - 1) + "\ud83d\ude00");
  assert.equal(parsed.turns[0].text.length, Transcript.LIMITS.chars - 1);
});

test("more turns than the cap are dropped and the page is told", () => {
  const many = Array.from({ length: Transcript.LIMITS.turns + 5 }, (_, i) => "Dana Whitlock: line " + i).join("\n");
  const parsed = Transcript.parse(many);
  assert.equal(parsed.turns.length, Transcript.LIMITS.turns);
  assert.equal(parsed.tooManyTurns, true);
  assert.equal(parsed.turns[parsed.turns.length - 1].n, Transcript.LIMITS.turns);
});

test("the caps are the ones the page states", () => {
  assert.deepEqual([Transcript.LIMITS.chars, Transcript.LIMITS.turns, Transcript.LIMITS.speakers], [200000, 2000, 12]);
});

test("a very long line with no breaks is read without delay", () => {
  const started = Date.now();
  Transcript.parse("Dana Whitlock: " + "word ".repeat(39000));
  Transcript.parse("A ".repeat(90000));
  Transcript.parse("(".repeat(100000));
  assert.ok(Date.now() - started < 3000);
});

test("a speaker name is cut at its cap and holds no angle brackets", () => {
  const parsed = Transcript.parse(lines("WEBVTT", "", "00:00:01.000 --> 00:00:02.000", "<v " + "N".repeat(79) + ">Hello.</v>"));
  assert.ok(parsed.turns[0].speaker.length <= Transcript.LIMITS.speaker);
  assert.doesNotMatch(parsed.turns[0].speaker, /[<>]/);
});

test("names such as __proto__ and constructor are just names", () => {
  const parsed = Transcript.parse(lines("Constructor: one", "Constructor: two", "ToString: three"));
  assert.deepEqual(parsed.speakers, [
    { name: "Constructor", turns: 2 },
    { name: "ToString", turns: 1 },
  ]);
});

test("markup in a plain transcript is kept as the text it is", () => {
  const parsed = Transcript.parse('Dana Whitlock: <img src=x onerror=alert(1)> and <script>alert(2)</script>');
  assert.equal(parsed.turns[0].text, "<img src=x onerror=alert(1)> and <script>alert(2)</script>");
});

test("where() names the speaker and the time, or the turn number when there is no time", () => {
  assert.equal(Transcript.where({ n: 3, speaker: "Dana Whitlock", time: "00:01:02", text: "" }), "Dana Whitlock, 00:01:02");
  assert.equal(Transcript.where({ n: 3, speaker: "Dana Whitlock", time: "", text: "" }), "Dana Whitlock, turn 3");
  assert.equal(Transcript.where({ n: 3, speaker: "", time: "", text: "" }), "Unknown speaker, turn 3");
});

// ---- Names over the cap, and characters with no width ----

test("a voice tag longer than the speaker cap is not kept in part, so no cut name is ever shown or sent", () => {
  const long = "Jane Doe of the Secret Corporation Buying Team jane.doe@secretcorp.example";
  assert.ok(long.length > Transcript.LIMITS.speaker && long.length <= 80);
  const parsed = Transcript.parse(lines("WEBVTT", "", "00:00:01.000 --> 00:00:02.000", "<v " + long + ">Hello.</v>"));
  assert.deepEqual(parsed.turns, [{ speaker: "", time: "00:00:01", text: "Hello.", n: 1 }]);
  assert.deepEqual(parsed.speakers, []);
  assert.doesNotMatch(JSON.stringify(parsed), /secretcorp|Jane/);
});

test("a voice tag of exactly the speaker cap is kept whole", () => {
  const name = "N".repeat(Transcript.LIMITS.speaker);
  const parsed = Transcript.parse(lines("WEBVTT", "", "00:00:01.000 --> 00:00:02.000", "<v " + name + ">Hello.</v>"));
  assert.equal(parsed.turns[0].speaker, name);
});

test("a name before a colon that is longer than the speaker cap is read as text, whole, and not as a cut name", () => {
  const long = "Bartholomew-Maximilian Featherstonehaugh-Cholmondeley Wolfeschlegelsteinhausen Falcon";
  assert.ok(long.length > Transcript.LIMITS.speaker);
  const parsed = Transcript.parse(lines("Dana Whitlock: Hello.", long + ": Hi there."));
  assert.deepEqual(parsed.turns, [{ speaker: "Dana Whitlock", time: "", text: "Hello. " + long + ": Hi there.", n: 1 }]);
  const cue = Transcript.parse(lines("1", "00:00:01,000 --> 00:00:02,000", long + ": Hi there."));
  assert.deepEqual(cue.turns, [{ speaker: "", time: "00:00:01", text: long + ": Hi there.", n: 1 }]);
});

test("no speaker name is ever a cut one: every name read is in the text whole", () => {
  const words = ["Dana", "Whitlock-Featherstonehaugh", "Wolfeschlegelsteinhausenbergerdorff", "Maximilian", "Cholmondeley"];
  for (let a = 0; a < words.length; a++)
    for (let b = 0; b < words.length; b++)
      for (let c = 0; c < words.length; c++) {
        const name = [words[a], words[b], words[c], words[(a + b + c) % words.length]].join(" ");
        const parsed = Transcript.parse(name + ": Hello.");
        const speaker = parsed.turns[0].speaker;
        assert.ok(speaker === "" ? name.length > Transcript.LIMITS.speaker : speaker === name, name);
      }
});

test("characters with no width inside a word are taken out, so the word is read as it looks", () => {
  const parsed = Transcript.parse("Dana Whitlock: Ask Dun\u200bmar\u200drow and Dun\u2060mar\ufeffrow, then Dun\u200cmarrow.");
  assert.equal(parsed.turns[0].text, "Ask Dunmarrow and Dunmarrow, then Dunmarrow.");
});

// ---- Lines left unread past the cap on turns ----

test("a speaker line with no words does not hide that the turns past the cap were not read", () => {
  const rows = Array.from({ length: 2100 }, (_, i) => "Al: line " + (i + 1));
  const parsed = Transcript.parse("Bo:\n" + rows.join("\n"));
  assert.equal(parsed.turns.length, 2000);
  assert.equal(parsed.tooManyTurns, true);
  assert.equal(parsed.turns[1999].text, "line 2000");
  // Several empty speaker lines, spread out, change nothing.
  const spread = Transcript.parse(rows.map((row, i) => (i % 500 === 0 ? "Bo:\n" : "") + row).join("\n"));
  assert.equal(spread.turns.length, 2000);
  assert.equal(spread.tooManyTurns, true);
});

test("a transcript with exactly the cap of turns is read whole, and is not said to be cut, with an empty speaker line or blank lines after it or not", () => {
  const rows = Array.from({ length: 2000 }, (_, i) => "Al: line " + (i + 1)).join("\n");
  for (const text of [rows, "Bo:\n" + rows, rows + "\nBo:", rows + "\n\n  \n", "Bo:\n" + rows + "\n\n"]) {
    const parsed = Transcript.parse(text);
    assert.equal(parsed.turns.length, 2000);
    assert.equal(parsed.tooManyTurns, false);
  }
  const more = Transcript.parse("Bo:\n" + rows + "\nmore words for the last turn");
  assert.equal(more.tooManyTurns, false);
  assert.equal(more.turns[1999].text, "line 2000 more words for the last turn");
});
