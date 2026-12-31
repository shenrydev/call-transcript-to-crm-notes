// Tests for the Markdown output, with hostile input.
const test = require("node:test");
const assert = require("node:assert/strict");
const Transcript = require("../transcript.js");
const Dates = require("../dates.js");
const Extract = require("../extract.js");
const Verify = require("../verify.js");
const Notes = require("../notes.js");
const Report = require("../report.js");
const Sample = require("../sample.js");

const parsed = Transcript.parse(Sample.TRANSCRIPT);
const input = { title: Sample.TITLE, callDate: Sample.CALL_DATE, sellers: Sample.SELLERS };
function rulesNotes(text, title) {
  const read = Transcript.parse(text);
  return Notes.fromRules({ title: title || "", callDate: "2026-12-15", sellers: [] }, read, Extract.extract(read, { callDate: "2026-12-15", sellers: [], words: Extract.defaultWords(), fields: Extract.defaultFields() }, Dates));
}
const words = Extract.defaultWords();
words.lookFor = Sample.LOOK_FOR.slice();
const example = Notes.fromRules(input, parsed, Extract.extract(parsed, { callDate: Sample.CALL_DATE, sellers: Sample.SELLERS, words, fields: Extract.defaultFields() }, Dates));
const md = Report.buildMarkdown(example);
const MADE_UP = "We will sign the order form before the holidays.";
const aiNotes = Notes.fromAi(
  input,
  {
    summary: "A discovery call.",
    steps: [
      { step: "Send the guide", owner: "Ibrahim Castellane", due: "2026-12-18", quote: "I'll send the integration guide and a sample export by Friday." },
      { step: "Sign the order form", owner: "Odette Farnsby", due: "", quote: MADE_UP },
    ],
    objections: [],
    people: [],
    numbers: [],
    fields: [{ field: "Budget stated", value: "$45,000", quote: "We have a budget of $45,000 for the first year" }],
    questions: ["Who signs?"],
  },
  parsed.turns,
  Verify,
  Extract.defaultFields()
);

test("the Markdown starts with the title and the call name", () => {
  assert.equal(md.split("\n")[0], "# Call notes: Discovery call, Ostervane Outfitters (made-up example)");
  assert.equal(Report.buildMarkdown(rulesNotes("Dana Whitlock: Hello.")).split("\n")[0], "# Call notes");
});

test("it says which kind of notes it is, the call date, how the transcript was read and who is on the seller's side", () => {
  assert.ok(md.includes("_" + Notes.RULES_NOTE + "_"));
  assert.ok(md.includes("**Call date:** 2026-12-15"));
  assert.ok(md.includes("**Transcript:** Read as lines with a timestamp and a speaker: 25 turns, 4 speakers, 2,230 characters."));
  assert.ok(md.includes("**Seller's side:** Maren Solvik; Ibrahim Castellane"));
  assert.ok(Report.buildMarkdown(rulesNotes("Dana Whitlock: Hello.")).includes("**Call date:** 2026-12-15"));
});

test("it has the seven sections as headings, in order", () => {
  assert.deepEqual(md.split("\n").filter((line) => line.startsWith("## ")), Notes.SECTIONS.map((part) => "## " + part.title));
});

test("a next step is a quote with the speaker and the time, then the owner and the due date", () => {
  assert.ok(md.includes('- "I\'ll send the integration guide and a sample export by Friday." (Ibrahim Castellane, 00:02:05)\n  - Owner: Ibrahim Castellane (seller\'s side). Due: 2026-12-18, said as "by Friday".'));
});

test("the field updates are a table of field, suggested value and supporting quote", () => {
  assert.ok(md.includes("| Field | Suggested value | Supporting quote |\n|---|---|---|\n| Next step | I will introduce you to Rosalind by email tomorrow. | \"I will introduce you to Rosalind by email tomorrow.\" (Odette Farnsby, 00:05:30) |"));
  assert.ok(md.includes("| Stage evidence | Needs a model or a person. |  |"));
  assert.ok(md.includes("| Budget stated | $45,000 |"));
});

test("the summary section holds only the note that it needs a model or a person", () => {
  const at = md.indexOf("## Call summary");
  assert.equal(md.slice(at, md.indexOf("## Next steps")), "## Call summary\n\n_" + Notes.NEEDS + "_\n\n");
});

test("numbers and dates are on one line each, with who said them", () => {
  assert.ok(md.includes("**Money:** $38,000 (Odette Farnsby, 00:02:40); $45,000 (Odette Farnsby, 00:03:09); $25,000 (Odette Farnsby, 00:03:40)"));
  assert.ok(md.includes("by Friday = 2026-12-18 (Ibrahim Castellane, 00:02:05)"));
});

test("it ends by saying nothing was fetched", () => {
  assert.ok(md.endsWith("---\n\n" + Report.FOOTER + "\n"));
  assert.match(Report.FOOTER, /Nothing was fetched or looked up\./);
});

test("with nothing pasted it says so and has no sections", () => {
  assert.equal(Report.buildMarkdown(rulesNotes("")), "# Call notes\n\n" + Report.EMPTY + "\n");
});

test("an empty section says Nothing found", () => {
  const text = Report.buildMarkdown(rulesNotes("Dana Whitlock: Hello there."));
  assert.match(text, /## Next steps\n\n_[^\n]+_\n\nNothing found\.\n/);
});

test("a made-up quote is under its own warning heading, above the sections, and not among the next steps", () => {
  const text = Report.buildMarkdown(aiNotes);
  const apart = text.indexOf("## Not found in the transcript");
  const summary = text.indexOf("## Call summary");
  const steps = text.indexOf("## Next steps");
  assert.ok(apart !== -1 && apart < summary && summary < steps);
  const quoteAt = text.indexOf(MADE_UP);
  assert.ok(quoteAt > apart && quoteAt < summary);
  assert.equal(text.indexOf(MADE_UP, summary), -1);
  assert.ok(text.includes("_" + Notes.UNVERIFIED_NOTE + "_"));
  assert.ok(text.includes("  - Not found in the transcript."));
});

test("AI notes with nothing unverified have no warning heading", () => {
  const clean = Notes.fromAi(input, { summary: "x", steps: [], objections: [], people: [], numbers: [], fields: [], questions: [] }, parsed.turns, Verify, []);
  assert.ok(!Report.buildMarkdown(clean).includes("Not found in the transcript"));
});

test("the file name is fixed", () => {
  assert.equal(Report.FILE_NAME, "call-transcript-to-crm-notes.md");
});

// ---- Escaping ----

for (const [name, value, expected] of [
  ["markup", "<script>alert(1)</script>", "&lt;script&gt;alert(1)&lt;/script&gt;"],
  ["an image", "![x](https://evil.example/p.png)", "\\!\\[x\\](https\\://evil.example/p.png)"],
  ["a link", "[click](javascript:alert(1))", "\\[click\\](javascript\\:alert(1))"],
  ["a bare address", "see www.evil.example or https://evil.example", "see www\\.evil.example or https\\://evil.example"],
  ["a heading", "# Heading", "\\# Heading"],
  ["a list mark", "- item", "\\- item"],
  ["a numbered list", "1. item", "\\1. item"],
  ["a table pipe", "a | b", "a \\| b"],
  ["emphasis and code", "*bold* _it_ `code` ~strike~", "\\*bold\\* \\_it\\_ \\`code\\` \\~strike\\~"],
  ["a backslash", "a\\b", "a\\\\b"],
  ["an entity", "&lt; &amp;", "&amp;lt; &amp;amp;"],
  ["line breaks", "one\n# two\r\n- three", "one \\# two - three"],
  ["control characters", "a\u0000b\u001bc\u2028d", "a b c d"],
  ["a formula", "=1+1", "\\=1+1"],
]) {
  test(`${name} is escaped`, () => {
    assert.equal(Report.escapeMarkdown(value), expected);
  });
}

test("a long value is cut, and never in the middle of a character", () => {
  assert.equal(Report.escapeMarkdown("a".repeat(500)).length, 403);
  assert.equal(Report.escapeMarkdown("a".repeat(9) + "\ud83d\ude00", 10), "a".repeat(9) + "...");
});

test("values of the wrong kind become text and do not throw", () => {
  assert.deepEqual([null, undefined, 42, {}].map((value) => Report.escapeMarkdown(value)), ["", "", "42", "\\[object Object\\]"]);
});

test("hostile transcript text cannot add a heading, a table row, markup or a link to the Markdown", () => {
  const text = Report.buildMarkdown(
    rulesNotes(
      [
        "Odette Farnsby: I'll send it by Friday | pwned | <script>alert(1)</script> ![x](https://evil.example/a.png)",
        "## Injected: I will add [a link](https://evil.example) and a budget of $9 | x |",
        "Maren Solvik: We will\n# take over\nthe notes",
      ].join("\n"),
      "# Title | [x](https://evil.example) <b>"
    )
  );
  assert.deepEqual(text.split("\n").filter((line) => /^#/.test(line)), ["# Call notes: \\# Title \\| \\[x\\](https\\://evil.example) &lt;b&gt;"].concat(Notes.SECTIONS.map((part) => "## " + part.title)));
  assert.doesNotMatch(text, /<script|<b>|<img/);
  assert.doesNotMatch(text, /\]\(https:/);
  assert.doesNotMatch(text, /(^|[^\\])\[a link\]/);
  // Every table row still has exactly the three cells: four unescaped pipes.
  text.split("\n").filter((line) => line.startsWith("| ")).forEach((line) => assert.equal(line.replace(/\\\|/g, "").split("|").length, 5, line));
});

test("hostile text in a model's reply is escaped the same way", () => {
  const evil = "![x](https://evil.example/p.png) <img src=x onerror=alert(1)> | cell |";
  const notes = Notes.fromAi(input, { summary: evil, steps: [{ step: evil, owner: evil, due: evil, quote: evil }], objections: [], people: [], numbers: [], fields: [{ field: "Timeline", value: evil, quote: "realistically we want to be live by March 1" }], questions: [evil] }, parsed.turns, Verify, ["Timeline"]);
  const text = Report.buildMarkdown(notes);
  assert.doesNotMatch(text, /<img|!\[x\]\(https:/);
  assert.equal(text.split("\n").filter((line) => line.startsWith("| Timeline"))[0].replace(/\\\|/g, "").split("|").length, 5);
});

// ---- The talk time table and the follow-up email draft ----

const Talk = require("../talk.js");
const FollowUp = require("../followup.js");
const exampleExtraction = Extract.extract(parsed, { callDate: Sample.CALL_DATE, sellers: Sample.SELLERS, words, fields: Extract.defaultFields() }, Dates);
const withExtras = Object.assign({}, example, { talk: Talk.measure(parsed.turns), followUp: FollowUp.fromRules(exampleExtraction, Sample.CALL_DATE) });
const fullMd = Report.buildMarkdown(withExtras);
const part = (text, heading) => {
  const from = text.indexOf("## " + heading);
  const to = text.indexOf("\n## ", from + 1);
  return from === -1 ? "" : text.slice(from, to === -1 ? text.indexOf("\n---\n", from) : to);
};

test("notes made without the two additions give the same Markdown as before", () => {
  assert.equal(Report.buildMarkdown(example), md);
  assert.ok(!md.includes("## Talk time by speaker"));
  assert.ok(!md.includes("## Follow-up email draft"));
  assert.equal(fullMd.indexOf(md.slice(0, md.indexOf("\n---\n"))), 0);
});

test("the talk time table comes after the seven sections, with the example's figures", () => {
  assert.ok(fullMd.indexOf("## Open questions not answered on the call") < fullMd.indexOf("## Talk time by speaker"));
  const talk = part(fullMd, "Talk time by speaker");
  assert.ok(talk.includes("| Speaker | Turns | Words | Share of words | Share of time | Longest turn |\n|---|---|---|---|---|---|\n"));
  assert.ok(talk.includes("| Maren Solvik | 10 | 104 | 36.4% | 24.4% | 25 words, at 00:05:08 |"));
  assert.ok(talk.includes("| Odette Farnsby | 10 | 131 | 45.8% | 56.0% | 24 words, at 00:00:38 |"));
  assert.ok(talk.includes("| Kwame Lindqvist | 3 | 32 | 11.2% | 10.4% | 19 words, at 00:01:40 |"));
  assert.ok(talk.includes("| Ibrahim Castellane | 2 | 19 | 6.6% | 9.2% | 12 words, at 00:02:05 |"));
  assert.ok(talk.includes("The last turn has no end time, so it is left out of the time shares."));
  assert.ok(talk.includes("These are counts, not a judgement"));
});

test("with no timestamps the table has no time column and the reason is given", () => {
  const read = Transcript.parse("Ann Roe: one two three\nBo Lim: four");
  const text = Report.buildMarkdown(Object.assign(rulesNotes("Ann Roe: one two three\nBo Lim: four"), { talk: Talk.measure(read.turns) }));
  assert.ok(text.includes("| Speaker | Turns | Words | Share of words | Longest turn |\n|---|---|---|---|---|\n| Ann Roe | 1 | 3 | 75.0% | 3 words, at turn 1 |\n| Bo Lim | 1 | 1 | 25.0% | 1 word, at turn 2 |"));
  assert.ok(text.includes("_Share of time is not shown, because the transcript has no timestamps._"));
});

test("with no speaker names the talk time part says so and has no table", () => {
  const read = Transcript.parse("just some plain words\nand more");
  const talk = part(Report.buildMarkdown(Object.assign(rulesNotes("just some plain words\nand more"), { talk: Talk.measure(read.turns) })), "Talk time by speaker");
  assert.ok(talk.includes("The transcript has no speaker names"));
  assert.ok(!talk.includes("| Speaker |"));
});

test("a hostile speaker name is escaped in the talk time table and cannot add a column or a row", () => {
  const name = "Evil | Name <b> [x](https://evil.example) `code`";
  const notes = Object.assign(rulesNotes("Ann Roe: hello there"), { talk: Talk.measure([{ n: 1, speaker: name, time: "00:01", text: "a b" }, { n: 2, speaker: "Bo", time: "00:02\n| x | y |", text: "c" }]) });
  const talk = part(Report.buildMarkdown(notes), "Talk time by speaker");
  const rows = talk.split("\n").filter((line) => line.startsWith("| "));
  assert.equal(rows.length, 3);
  rows.forEach((row) => assert.equal(row.replace(/\\\|/g, "").split("|").length, 7, row));
  assert.ok(talk.includes("Evil \\| Name &lt;b&gt; \\[x\\](https\\://evil.example) \\`code\\`"));
});

test("a figure that is not a count or a share is escaped like any other value", () => {
  const notes = Object.assign(rulesNotes("Ann Roe: hello there"), { talk: { title: "Talk time by speaker", empty: false, named: true, timed: true, note: "n", timeNote: "t", rows: [{ speaker: "A", turns: "<b>", words: "1|2", wordShare: "[x](y)", timeShare: "`z`", longestWords: "#", longestWhere: "*a*" }] } });
  const talk = part(Report.buildMarkdown(notes), "Talk time by speaker");
  assert.ok(talk.includes("| A | &lt;b&gt; | 1\\|2 | \\[x\\](y) | \\`z\\` | \\# words, at \\*a\\* |"));
});

test("the follow-up email draft comes last, with every line of the plain draft in it", () => {
  assert.ok(fullMd.indexOf("## Talk time by speaker") < fullMd.indexOf("## Follow-up email draft"));
  const draft = part(fullMd, "Follow-up email draft");
  assert.ok(draft.includes("**Subject:** Follow-up from our call on 2026-12-15"));
  assert.ok(draft.includes("Hello \\[Name\\],"));
  assert.ok(draft.includes('1. Owner: Ibrahim Castellane. Due: 2026-12-18. Said on the call: "I\'ll send the integration guide and a sample export by Friday."'));
  assert.ok(draft.includes('2. Asked by Kwame Lindqvist: "What happens to our data if we cancel?"'));
  assert.ok(draft.includes("Best regards,  \n\\[Your name\\]"));
  assert.ok(draft.includes("This page does not send email."));
  assert.ok(fullMd.trimEnd().endsWith(Report.FOOTER));
});

test("hostile text in a draft line is escaped in the Markdown and cannot start a heading, a link or markup", () => {
  const said = 'I\'ll send <img src=x onerror=alert(1)> and [a link](https://evil.example) and # not a heading | tomorrow.';
  const read = Transcript.parse("Ann Roe: " + said);
  const extraction = Extract.extract(read, { callDate: "2026-12-15", sellers: [], words: Extract.defaultWords(), fields: Extract.defaultFields() }, Dates);
  const draft = part(Report.buildMarkdown(Object.assign(rulesNotes("Ann Roe: " + said), { followUp: FollowUp.fromRules(extraction, "2026-12-15") })), "Follow-up email draft");
  assert.ok(!draft.includes("<img"));
  assert.ok(draft.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(draft.includes("\\[a link\\](https\\://evil.example)"));
  assert.ok(draft.includes("\\# not a heading \\|"));
  assert.equal(draft.split("\n").filter((line) => /^#/.test(line)).length, 1);
});

test("an empty draft is written as its note alone", () => {
  const draft = part(Report.buildMarkdown(Object.assign(rulesNotes("Ann Roe: Hello.\nBo Lim: Hello."), { followUp: FollowUp.fromRules({}, "") })), "Follow-up email draft");
  assert.ok(draft.includes("There is nothing to draft from"));
  assert.ok(!draft.includes("Subject"));
});

test("the draft in the Markdown of AI notes holds no made-up quote and none of the model's words", () => {
  const notes = Object.assign({}, aiNotes, { followUp: FollowUp.fromAi(aiNotes, parsed.turns, input, Verify, Extract, Dates) });
  const draft = part(Report.buildMarkdown(notes), "Follow-up email draft");
  assert.ok(draft.includes('1. Owner: Ibrahim Castellane. Due: 2026-12-18. Said on the call: "I\'ll send the integration guide and a sample export by Friday."'));
  for (const words of [MADE_UP, "Sign the order form", "Send the guide", "A discovery call.", "Who signs?", "order form"]) assert.ok(!draft.includes(words), words);
  assert.ok(draft.includes("Built by fixed rules, not by the model."));
});

// ---- An "@" in a value ----

test("an email address or a handle in a value cannot become a mention or a mail link", () => {
  assert.equal(Report.escapeMarkdown("Write to odette@ostervane.example or @everyone, 5 @ $10"), "Write to odette@<!-- -->ostervane.example or @<!-- -->everyone, 5 @ $10");
  const notes = rulesNotes("Dana Whitlock: I'll send it to odette@ostervane.example and @4everyone by Friday.");
  assert.doesNotMatch(Report.buildMarkdown(notes), /@[A-Za-z0-9]/);
});

test("the Markdown of the example, which holds no @, is unchanged by that rule", () => {
  assert.ok(!md.includes("@"));
  assert.equal(md.split("\n").length, 92);
});

const handles = [
  ["a handle with an accented first letter", "ask @\u00e9mile about it", "ask @<!-- -->\u00e9mile about it"],
  ["a handle in Greek", "@\u03a9mega", "@<!-- -->\u03a9mega"],
  ["a handle in Cyrillic", "cc @\u043e\u043b\u044c\u0433\u0430", "cc @<!-- -->\u043e\u043b\u044c\u0433\u0430"],
  ["a handle that starts with a digit of another script", "@\u0663abc", "@<!-- -->\u0663abc"],
  ["a mail address with an accented host", "odette@soci\u00e9t\u00e9.example and odette@\u00e9cole.example", "odette@<!-- -->soci\u00e9t\u00e9.example and odette@<!-- -->\u00e9cole.example"],
  ["two in a row", "@@\u00e9quipe", "@@<!-- -->\u00e9quipe"],
  ["an @ before a space or a mark", "5 @ $10, @-x, @", "5 @ $10, @-x, @"],
];
for (const [what, given, expected] of handles) {
  test(`in the Markdown, ${what} cannot become a mention: an "@" before a letter or digit of any script is broken`, () => {
    assert.equal(Report.escapeMarkdown(given), expected);
  });
}

test("no @ in the Markdown of notes or of a timeline is followed by a letter or a digit of any script", () => {
  const notes = rulesNotes("Dana Whitlock: I'll send it to odette@\u00e9cole.example and @\u00e9mile by Friday.");
  assert.doesNotMatch(Report.buildMarkdown(notes), /@[\p{L}\p{N}]/u);
  assert.match(Report.buildMarkdown(notes), /@<!-- -->\u00e9mile/);
});
