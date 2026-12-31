// Tests for the saved field template: the file that is written, the strict
// check on a file that is loaded, and that nothing in a refused file is used.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Extract = require("../extract.js");
const Template = require("../template.js");

const FIELDS = ["Money", "Sign-off", "Deadline", "Rival", "Champion"];
const WORDS = [["budget", "quote was"], ["sign off", "approves"], ["live by", "contract ends"], ["looking at"], []];
const good = () => JSON.parse(Template.serialize(FIELDS, WORDS));

test("a template file holds the format, the version and each field with its words, and nothing else", () => {
  const text = Template.serialize(FIELDS, WORDS);
  assert.ok(text.endsWith("}\n"));
  assert.deepEqual(JSON.parse(text), {
    format: "call-transcript-to-crm-notes field template",
    version: 1,
    fields: [
      { name: "Money", words: ["budget", "quote was"] },
      { name: "Sign-off", words: ["sign off", "approves"] },
      { name: "Deadline", words: ["live by", "contract ends"] },
      { name: "Rival", words: ["looking at"] },
      { name: "Champion", words: [] },
    ],
  });
  assert.equal(Template.FILE_NAME, "call-transcript-to-crm-notes-fields.json");
});

test("a template loads back to the same fields and the same words", () => {
  assert.deepEqual(Template.read(Template.serialize(FIELDS, WORDS), Extract), { ok: true, fields: FIELDS, words: WORDS });
  assert.deepEqual(Template.read(Template.serialize(FIELDS, WORDS).replace(/\n/g, "\r\n"), Extract), { ok: true, fields: FIELDS, words: WORDS });
});

test("the starting field list saves and loads with no words for any field", () => {
  const fields = Extract.defaultFields();
  const back = Template.read(Template.serialize(fields, []), Extract);
  assert.deepEqual(back, { ok: true, fields, words: [[], [], [], [], [], []] });
});

// A file pinned as it was first written, so a later change cannot stop it loading.
const PINNED = '{"format":"call-transcript-to-crm-notes field template","version":1,"fields":[{"name":"Pain (in their words)","words":["takes","hours every"]},{"name":"Next step","words":[]}]}';

test("a version 1 template pinned in this test still loads to the same list", () => {
  assert.deepEqual(Template.read(PINNED, Extract), { ok: true, fields: ["Pain (in their words)", "Next step"], words: [["takes", "hours every"], []] });
});

test("what is typed in the box, saved and loaded again gives the same box", () => {
  const typed = "Money: budget, quote was\nSign-off: sign off, approves\nChampion";
  const read = Extract.parseFieldRules(typed);
  const back = Template.read(Template.serialize(read.fields, read.words), Extract);
  assert.equal(Extract.fieldRulesText(back.fields, back.words), typed);
});

const notOurs = [
  ["an empty file", ""],
  ["plain text", "Money: budget"],
  ["a list", "[]"],
  ["null", "null"],
  ["a saved notes file", '{"format":"call-transcript-to-crm-notes saved notes","version":1}'],
  ["an object with no format", '{"version":1,"fields":[]}'],
  ["broken JSON", '{"format":"call-transcript-to-crm-notes field template"'],
];
for (const [name, text] of notOurs) {
  test(`${name} is refused as not a field template`, () => {
    assert.deepEqual(Template.read(text, Extract), { ok: false, message: Template.MESSAGES.json });
  });
}

test("a template from a newer version is refused, and says so", () => {
  const value = good();
  value.version = 3;
  assert.deepEqual(Template.read(JSON.stringify(value), Extract), { ok: false, message: Template.MESSAGES.version });
});

test("a file that is too long, or is not text, is not read at all", () => {
  assert.deepEqual(Template.read(" ".repeat(Template.LIMITS.chars + 1), Extract), { ok: false, message: Template.MESSAGES.large });
  for (const value of [null, undefined, 7, {}]) assert.deepEqual(Template.read(value, Extract), { ok: false, message: Template.MESSAGES.large });
});

const breaks = [
  ["a version of 0", (v) => (v.version = 0)],
  ["a version written as text", (v) => (v.version = "1")],
  ["an extra part", (v) => (v.note = "x")],
  ["no fields part", (v) => delete v.fields],
  ["fields that are not a list", (v) => (v.fields = {})],
  ["no field at all", (v) => (v.fields = [])],
  ["too many fields", (v) => (v.fields = Array.from({ length: 13 }, (_, i) => ({ name: "Field " + i, words: [] })))],
  ["a field that is text", (v) => (v.fields[0] = "Money")],
  ["a field that is null", (v) => (v.fields[0] = null)],
  ["a field with an extra part", (v) => (v.fields[0].rule = "x")],
  ["a field with no words part", (v) => delete v.fields[0].words],
  ["a field name that is a number", (v) => (v.fields[0].name = 7)],
  ["a field name that starts like a formula", (v) => (v.fields[0].name = "=1+1")],
  ["a field name with markup", (v) => (v.fields[0].name = "<b>Money</b>")],
  ["a field name with a colon", (v) => (v.fields[0].name = "Money: x")],
  ["a field name that is too long", (v) => (v.fields[0].name = "x".repeat(41))],
  ["a field name with a space at the end", (v) => (v.fields[0].name = "Money ")],
  ["a field name with a line break", (v) => (v.fields[0].name = "Mon\ney")],
  ["a field name used twice", (v) => (v.fields[1].name = "money")],
  ["words that are not a list", (v) => (v.fields[0].words = "budget")],
  ["too many words for a field", (v) => (v.fields[0].words = Array.from({ length: 13 }, (_, i) => "word" + i))],
  ["a word that is a pattern", (v) => (v.fields[0].words = ["(a+)+$"])],
  ["a word with a capital", (v) => (v.fields[0].words = ["Budget"])],
  ["a word used twice", (v) => (v.fields[0].words = ["budget", "budget"])],
  ["a word that is too long", (v) => (v.fields[0].words = ["x".repeat(41)])],
  ["a word that is one letter", (v) => (v.fields[0].words = ["x"])],
  ["a word that is a number", (v) => (v.fields[0].words = [7])],
  ["a word with a space at the end", (v) => (v.fields[0].words = ["budget "])],
  ["a word with markup", (v) => (v.fields[0].words = ["<img src=x>"])],
];
for (const [name, change] of breaks) {
  test(`a template with ${name} is refused whole`, () => {
    const value = good();
    change(value);
    assert.deepEqual(Template.read(JSON.stringify(value), Extract), { ok: false, message: Template.MESSAGES.shape });
  });
}

test("a template that tries to reach the prototype of an object is refused, and nothing is changed", () => {
  const text = Template.serialize(FIELDS, WORDS);
  assert.equal(Template.read(text.replace('"version": 1,', '"version": 1, "__proto__": {"polluted": true},'), Extract).ok, false);
  assert.equal(Template.read(text.replace('"name": "Money",', '"name": "Money", "__proto__": {"polluted": true},'), Extract).ok, false);
  assert.equal({}.polluted, undefined);
});

test("no message about a refused template repeats anything from the file", () => {
  const marker = "MARKER-51c9";
  const value = good();
  value.fields[0].name = "<" + marker + ">";
  for (const text of [JSON.stringify(value), marker, '{"format":"' + marker + '"}']) {
    const back = Template.read(text, Extract);
    assert.equal(back.ok, false);
    assert.ok(!JSON.stringify(back).includes(marker));
  }
});

test("no named qualification framework is shipped: not in the page, its scripts or the starting field list", () => {
  const root = path.join(__dirname, "..");
  const names = /\b(BANT|MEDDIC|MEDDPICC|MEDDICC|SPICED|SPIN selling|CHAMP|GPCT|GPCTBA|ANUM|FAINT|NEAT selling)\b/;
  for (const name of ["index.html", "app.js", "extract.js", "template.js", "sample.js", "notes.js", "README.md", "SECURITY.md"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, name), "utf8"), names, name);
  }
  assert.deepEqual(Extract.defaultFields(), ["Next step", "Next step date", "Stage evidence", "Decision process", "Timeline", "Budget stated"]);
});
