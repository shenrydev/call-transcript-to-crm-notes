// Tests for masking before AI mode sends: what is replaced, what is not,
// that the request holds none of the real text, and that every
// placeholder is put back in the notes afterwards. Every address and
// number below is made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const Mask = require("../mask.js");
const Ai = require("../ai.js");
const Notes = require("../notes.js");
const Verify = require("../verify.js");
const Report = require("../report.js");
const Csv = require("../csv.js");
const Transcript = require("../transcript.js");

const one = (text, terms) => {
  const state = Mask.newState(terms || []);
  return { text: Mask.maskText(text, state), entries: state.entries };
};

// ---- Email addresses ----

const emails = [
  "odette@ostervane.example",
  "odette.farnsby+rota@mail.ostervane.example",
  "O_Farnsby99@ostervane-outfitters.example",
  "a@b.example",
  "kwame%it@ostervane.example",
];
for (const email of emails) {
  test(`the email address ${email} is replaced, and nothing of it is left`, () => {
    const made = one("Write to " + email + ", please.");
    assert.equal(made.text, "Write to [EMAIL 1], please.");
    assert.deepEqual(made.entries, [{ token: "[EMAIL 1]", kind: "email", original: email }]);
  });
}

test("an email address at the end of a sentence loses its address and keeps the full stop", () => {
  assert.equal(one("Send it to odette@ostervane.example.").text, "Send it to [EMAIL 1].");
  assert.equal(one("(odette@ostervane.example)").text, "([EMAIL 1])");
  assert.equal(one("<odette@ostervane.example>").text, "<[EMAIL 1]>");
});

for (const text of ["We pay 5 @ $10 each.", "Meet @ noon.", "user@localhost", "@handle said so", "a@b"]) {
  test(`${JSON.stringify(text)} holds no email address, so nothing is replaced`, () => {
    assert.equal(one(text).text, text);
  });
}

// ---- Phone numbers ----

const phones = ["555-0142", "555 0142", "(555) 010-0142", "+1 555 010 0142", "555.010.0142", "+44 20 5550 0142", "5550100142", "1-555-010-0142"];
for (const phone of phones) {
  test(`the phone number ${phone} is replaced, and nothing of it is left`, () => {
    const made = one("Call me on " + phone + " tomorrow.");
    assert.equal(made.text, "Call me on [PHONE 1] tomorrow.");
    assert.equal(made.entries[0].original, phone);
  });
}

const notPhones = [
  "We run 14 depots and 85 seats.",
  "The budget is $45,000 for 2027.",
  "Their quote was $1250000 a year.",
  "It is due on 2026-12-18.",
  "It is due on 18.12.2026 or 12-18-2026.",
  "At 00:12:34 she said 120 seats.",
  "We have 1,200,000 records.",
  "Growth was 12345678% last year.",
  "Order A123456 shipped.",
  "Version 2.1 of plan 3.",
  "Room 555 012.",
];
for (const text of notPhones) {
  test(`${JSON.stringify(text)} holds no phone number, so nothing is replaced`, () => {
    assert.equal(one(text).text, text);
  });
}

test("a run of more than 15 digits is masked too: it is no phone number, but masking errs on the side of hiding a long card or account number", () => {
  const made = one("Card 1234 5678 9012 3456 7890.");
  assert.equal(made.text, "Card [PHONE 1].");
  assert.equal(made.entries[0].original, "1234 5678 9012 3456 7890");
});

// ---- Listed words ----

test("a listed word is replaced as a whole word, in any capitals, and keeps its own capitals for putting back", () => {
  const made = one("Rosalind Achterberg signs. ROSALIND ACHTERBERG said so, and rosalind achterberg agreed.", ["Rosalind Achterberg"]);
  assert.equal(made.text, "[WORD 1] signs. [WORD 2] said so, and [WORD 3] agreed.");
  assert.deepEqual(made.entries.map((entry) => entry.original), ["Rosalind Achterberg", "ROSALIND ACHTERBERG", "rosalind achterberg"]);
});

test("a listed word is not replaced inside a longer word", () => {
  assert.equal(one("Ann sent the annual plan to Joann and ann.", ["ann"]).text, "[WORD 1] sent the annual plan to Joann and [WORD 2].");
  assert.equal(one("Dunmarrow2 and preDunmarrow, not Dunmarrow.", ["dunmarrow"]).text, "Dunmarrow2 and preDunmarrow, not [WORD 1].");
});

test("a listed word that overlaps an email address or another word leaves no piece behind", () => {
  assert.equal(one("Mail odette@ostervane.example now.", ["ostervane"]).text, "Mail [EMAIL 1] now.");
  assert.equal(one("Ask Odette Farnsby Lindqvist today.", ["Odette Farnsby", "Farnsby Lindqvist"]).text, "Ask [WORD 1] today.");
  assert.equal(one("mail odette@ostervane.example", ["mail odette"]).entries[0].original, "mail odette@ostervane.example");
});

test("a listed word with marks in it is looked for as plain text", () => {
  assert.equal(one("We use A+B Tools and O'Neil & Co. here.", ["a+b tools", "o'neil & co."]).text, "We use [WORD 1] and [WORD 2] here.");
});

test("text that already looks like a placeholder is replaced too, so it is put back exactly", () => {
  const made = one("The form says [EMAIL 1] and [phone 22] here. Mail odette@ostervane.example.");
  assert.equal(made.text, "The form says [WORD 1] and [WORD 2] here. Mail [EMAIL 1].");
  assert.equal(Mask.restore(made.text, made.entries), "The form says [EMAIL 1] and [phone 22] here. Mail odette@ostervane.example.");
});

// ---- The list of extra words ----

test("the list of extra words is read with commas or line breaks between them, and may be empty", () => {
  assert.deepEqual(Mask.parseTerms(""), { ok: true, terms: [] });
  assert.deepEqual(Mask.parseTerms(" Rosalind Achterberg ,dunmarrow\nOstervane  Outfitters,, "), { ok: true, terms: ["Rosalind Achterberg", "dunmarrow", "Ostervane Outfitters"] });
  assert.deepEqual(Mask.parseTerms("Dunmarrow, dunmarrow, DUNMARROW"), { ok: true, terms: ["Dunmarrow"] });
});

for (const bad of ["(a+)+$", ".*", "x", "[a-z]+", "a{1,99}", "<script>", "=1+1", "y".repeat(61), Array.from({ length: 41 }, (_, i) => "word" + i).join(","), "a|b", "back\\slash"]) {
  test(`the list of extra words ${JSON.stringify(bad.slice(0, 24))} is refused`, () => {
    assert.deepEqual(Mask.parseTerms(bad), { ok: false, message: Mask.MESSAGES.terms });
  });
}

test("a list that is not text is refused", () => {
  for (const value of [null, undefined, 7, [], {}]) assert.equal(Mask.parseTerms(value).ok, false);
});

// ---- A whole request ----

const TEXT = [
  "Maren Solvik: Thanks, Odette. What is the best address for the proposal?",
  "Odette Farnsby: Send it to odette.farnsby@ostervane.example, and copy Rosalind Achterberg on rosalind@ostervane.example.",
  "Odette Farnsby: My mobile is 555-0142, or the desk on (555) 010-0199. Dunmarrow quoted us $38,000.",
  "Maren Solvik: I'll send the proposal to odette.farnsby@ostervane.example by Friday.",
].join("\n");
const turns = () => Ai.turnFields(Transcript.parse(TEXT).turns, []);
const input = () => ({ callDate: "2026-12-15", sellers: ["Maren Solvik"], crmFields: ["Next step", "Dunmarrow price"] });
const TERMS = ["Rosalind Achterberg", "Dunmarrow", "Odette Farnsby"];
const SECRETS = ["odette.farnsby@ostervane.example", "rosalind@ostervane.example", "555-0142", "(555) 010-0199", "010-0199", "Rosalind", "Achterberg", "Dunmarrow", "Odette Farnsby", "ostervane"];

test("a masked request replaces 2 email addresses, 2 phone numbers and 3 listed words, and counts them", () => {
  const made = Mask.apply(turns(), input(), TERMS);
  assert.equal(made.ok, true);
  assert.deepEqual(made.counts, { email: 2, phone: 2, word: 3 });
  assert.equal(Mask.summary(made.counts), "2 email addresses, 2 phone numbers and 3 listed words or phrases");
  assert.deepEqual(made.turns.map((turn) => turn.text), [
    "Thanks, Odette. What is the best address for the proposal?",
    "Send it to [EMAIL 1], and copy [WORD 2] on [EMAIL 2].",
    "My mobile is [PHONE 1], or the desk on [PHONE 2]. [WORD 3] quoted us $38,000.",
    "I'll send the proposal to [EMAIL 1] by Friday.",
  ]);
  assert.deepEqual(made.turns.map((turn) => turn.speaker), ["Maren Solvik", "[WORD 1]", "[WORD 1]", "Maren Solvik"]);
  assert.deepEqual(made.input, { callDate: "2026-12-15", sellers: ["Maren Solvik"], crmFields: ["Next step", "[WORD 3] price"] });
});

test("the same text gets the same placeholder everywhere it appears", () => {
  const made = Mask.apply(turns(), input(), TERMS);
  assert.equal(made.entries.length, 7);
  assert.equal(new Set(made.entries.map((entry) => entry.token)).size, 7);
  assert.equal(new Set(made.entries.map((entry) => entry.kind + entry.original)).size, 7);
});

for (const provider of ["anthropic", "openai"]) {
  test(`the masked request body for ${provider} holds none of the real addresses, numbers or listed words`, () => {
    const made = Mask.apply(turns(), input(), TERMS);
    const body = Ai.buildBody(provider, "some-model", made.input, made.turns);
    SECRETS.forEach((secret) => assert.ok(!body.toLowerCase().includes(secret.toLowerCase()), secret));
    assert.ok(body.includes("[EMAIL 1]"));
    // The unmasked body holds every one of them, so the check above means something.
    const plain = Ai.buildBody(provider, "some-model", input(), turns());
    SECRETS.forEach((secret) => assert.ok(plain.toLowerCase().includes(secret.toLowerCase()), secret));
  });
}

test("masking changes nothing but the text: turn numbers, timestamps, the call date and the instructions stay as they were", () => {
  const before = turns();
  const made = Mask.apply(before, input(), TERMS);
  assert.deepEqual(made.turns.map((turn) => [turn.n, turn.time]), before.map((turn) => [turn.n, turn.time]));
  const body = JSON.parse(Ai.buildBody("anthropic", "some-model", made.input, made.turns));
  assert.equal(body.system, Ai.SYSTEM);
  assert.deepEqual(body.output_config.format.schema, Ai.SCHEMA);
  assert.match(body.messages[0].content, /The date of the call, as set by the user: 2026-12-15/);
});

test("masking does not change what it was given", () => {
  const before = turns();
  const copy = JSON.parse(JSON.stringify(before));
  const given = input();
  Mask.apply(before, given, TERMS);
  assert.deepEqual(before, copy);
  assert.deepEqual(given, input());
});

test("a transcript with nothing to mask is sent exactly as it would be with masking off", () => {
  const plainTurns = Ai.turnFields(Transcript.parse("Dana Whitlock: I'll send the deck by Friday.\nOmar Vance: Thank you.").turns, []);
  const given = { callDate: "2026-12-15", sellers: ["Dana Whitlock"], crmFields: ["Next step"] };
  const made = Mask.apply(plainTurns, given, []);
  assert.deepEqual(made.counts, { email: 0, phone: 0, word: 0 });
  assert.equal(Ai.buildBody("anthropic", "some-model", made.input, made.turns), Ai.buildBody("anthropic", "some-model", given, plainTurns));
});

test("names in running text are not detected, and the module says so in plain words", () => {
  const made = Mask.apply(turns(), input(), []);
  assert.ok(made.turns[1].text.includes("Rosalind Achterberg"));
  assert.ok(made.turns[0].text.includes("Odette"));
  assert.match(Mask.NAMES_NOTE, /^Names in running text are not detected\./);
  assert.match(Mask.NAMES_NOTE, /is sent as it stands unless you list it/);
});

test("more than 500 different things to replace stops the request instead of sending some of them unmasked", () => {
  const many = [{ n: 1, speaker: "Dana Whitlock", time: "", text: Array.from({ length: 501 }, (_, i) => "p" + i + "@ostervane.example").join(" ") }];
  assert.deepEqual(Mask.apply(many, input(), []), { ok: false, message: Mask.MESSAGES.many });
  const few = [{ n: 1, speaker: "Dana Whitlock", time: "", text: Array.from({ length: 500 }, (_, i) => "p" + i + "@ostervane.example").join(" ") }];
  assert.equal(Mask.apply(few, { callDate: "", sellers: [], crmFields: [] }, []).ok, true);
});

test("a long line of text that only looks like addresses and numbers is read without hanging", () => {
  const started = Date.now();
  const text = "a".repeat(40000) + "@ " + "1 ".repeat(20000) + "x@".repeat(10000) + "(".repeat(5000) + "5".repeat(30000) + " " + ".-".repeat(10000);
  Mask.apply([{ n: 1, speaker: "", time: "", text }], input(), ["aa aa", "1 1", "x@x"]);
  assert.ok(Date.now() - started < 4000);
});

test("odd input is handled without a fault", () => {
  assert.deepEqual(Mask.apply(null, null, null), { ok: true, turns: [], input: { callDate: "", sellers: [], crmFields: [] }, entries: [], counts: { email: 0, phone: 0, word: 0 } });
  assert.equal(Mask.maskText(null, Mask.newState()), "");
  assert.equal(Mask.maskText(42, Mask.newState()), "42");
});

// ---- Putting the real text back ----

test("every placeholder in every text of a nested value is put back, in any capitals", () => {
  const made = Mask.apply(turns(), input(), TERMS);
  const value = { a: "Mail [EMAIL 1] or [email 2].", list: [{ deep: ["Call [PHONE 1]", 7, null, true] }], n: 3 };
  assert.deepEqual(Mask.restore(value, made.entries), {
    a: "Mail odette.farnsby@ostervane.example or rosalind@ostervane.example.",
    list: [{ deep: ["Call 555-0142", 7, null, true] }],
    n: 3,
  });
  // The value handed in is left as it was.
  assert.equal(value.a, "Mail [EMAIL 1] or [email 2].");
});

test("a placeholder that was never handed out is left as it is", () => {
  const made = Mask.apply(turns(), input(), TERMS);
  assert.equal(Mask.restore("See [EMAIL 9], [PHONE 0], [WORD 99] and [OTHER 1].", made.entries), "See [EMAIL 9], [PHONE 0], [WORD 99] and [OTHER 1].");
  assert.equal(Mask.restore("[EMAIL 1]", []), "[EMAIL 1]");
  assert.equal(Mask.restore("[EMAIL 1]", null), "[EMAIL 1]");
});

test("what is put back is not read again, so text cannot make the page expand it twice", () => {
  const entries = [
    { token: "[WORD 1]", kind: "word", original: "[EMAIL 1]" },
    { token: "[EMAIL 1]", kind: "email", original: "odette@ostervane.example" },
  ];
  assert.equal(Mask.restore("[WORD 1] and [EMAIL 1]", entries), "[EMAIL 1] and odette@ostervane.example");
});

test("putting text back cannot reach the prototype of an object", () => {
  const hostile = JSON.parse('{"__proto__": {"polluted": "[EMAIL 1]"}, "ok": "[EMAIL 1]"}');
  const back = Mask.restore(hostile, [{ token: "[EMAIL 1]", kind: "email", original: "x@y.example" }]);
  assert.equal(back.ok, "x@y.example");
  assert.equal(back.polluted, undefined);
  assert.equal({}.polluted, undefined);
});

test("masking and then putting back gives the turns as they were", () => {
  const before = turns();
  const made = Mask.apply(before, input(), TERMS);
  assert.deepEqual(Mask.restore(made.turns, made.entries), before);
  assert.deepEqual(Mask.restore(made.input, made.entries), input());
});

// ---- With the notes ----

// A stand-in reply, written the way a model would write it from the masked turns.
const reply = () => ({
  summary: "[WORD 1] asked for the proposal at [EMAIL 1]. [WORD 3] is the rival.",
  steps: [
    { step: "Send the proposal to [EMAIL 1]", owner: "Maren Solvik", due: "2026-12-18", quote: "I'll send the proposal to [EMAIL 1] by Friday." },
    { step: "Call the desk", owner: "Maren Solvik", due: "", quote: "I will call you on [PHONE 7] next week." },
  ],
  objections: [],
  people: [{ name: "[WORD 2]", role: "copied on the proposal" }],
  numbers: [{ label: "Rival quote", value: "$38,000", quote: "[WORD 3] quoted us $38,000." }],
  fields: [{ field: "[WORD 3] price", value: "$38,000", quote: "[WORD 3] quoted us $38,000." }],
  questions: ["Is [PHONE 1] the best number?"],
});

function maskedNotes() {
  const made = Mask.apply(turns(), input(), TERMS);
  const notes = Notes.fromAi({ title: "A call", callDate: "2026-12-15", sellers: ["Maren Solvik"] }, reply(), made.turns, Verify, made.input.crmFields);
  return { made, notes, shown: Mask.restore(notes, made.entries) };
}

test("quotes a model copied from the masked turns are found, and the notes then show the real text", () => {
  const { notes, shown } = maskedNotes();
  assert.deepEqual(notes.checked, { passed: 4, failed: 1 });
  const section = (id) => shown.sections.find((part) => part.id === id);
  assert.equal(section("steps").items[0].quote, "I'll send the proposal to odette.farnsby@ostervane.example by Friday.");
  assert.equal(section("steps").items[0].text, "Send the proposal to odette.farnsby@ostervane.example");
  assert.equal(section("summary").items[0].text, "Odette Farnsby asked for the proposal at odette.farnsby@ostervane.example. Dunmarrow is the rival.");
  assert.equal(section("people").items[0].text, "Rosalind Achterberg, copied on the proposal");
  assert.equal(section("numbers").items[0].where, "Odette Farnsby, turn 3");
  assert.deepEqual(section("fields").table.map((row) => [row.field, row.value, row.quote, row.speaker]), [
    ["Next step", "", "", ""],
    ["Dunmarrow price", "$38,000", "Dunmarrow quoted us $38,000.", "Odette Farnsby"],
  ]);
  assert.equal(section("questions").items[0].text, "Is 555-0142 the best number?");
});

test("a quote with a placeholder the model made up is still shown apart, with the placeholder left as written", () => {
  const { shown } = maskedNotes();
  assert.deepEqual(shown.unverified.items.map((item) => [item.label, item.quote, item.reason]), [["Next step", "I will call you on [PHONE 7] next week.", Verify.REASONS.missing]]);
});

test("a model that writes the real address, which it was never sent, fails the check", () => {
  const made = Mask.apply(turns(), input(), TERMS);
  const guess = reply();
  guess.steps = [{ step: "Send it", owner: "", due: "", quote: "I'll send the proposal to odette.farnsby@ostervane.example by Friday." }];
  const notes = Notes.fromAi({ title: "", callDate: "", sellers: [] }, guess, made.turns, Verify, made.input.crmFields);
  assert.equal(notes.sections.find((part) => part.id === "steps").items.length, 0);
  assert.equal(notes.unverified.items[0].label, "Next step");
});

test("the Markdown and the CSV of masked notes hold the real text, with an email address that cannot become a link", () => {
  const { shown } = maskedNotes();
  const markdown = Report.buildMarkdown(shown);
  assert.match(markdown, /I'll send the proposal to odette\.farnsby@<!-- -->ostervane\.example by Friday\./);
  assert.doesNotMatch(markdown, /\[EMAIL 1\]|\\\[EMAIL 1\\\]|@[A-Za-z0-9]/);
  const csv = Csv.build(shown);
  assert.match(csv, /Field update,Dunmarrow price,"\$38,000",,,"Dunmarrow quoted us \$38,000\.",Odette Farnsby/);
  assert.doesNotMatch(csv, /\[WORD|\[EMAIL/);
});

test("a formula hidden behind a placeholder is still neutralized in the CSV once it is put back", () => {
  const state = Mask.newState(["=cmd"]);
  const sent = Mask.maskText("=cmd", state);
  assert.equal(sent, "[WORD 1]");
  assert.equal(Csv.serialize([[Mask.restore(sent, state.entries)]]), "'=cmd");
});

// ---- Numbers side by side ----

const sideBySide = [
  ["call 415-555-0134 415-555-0199", "call [PHONE 1] [PHONE 2]"],
  ["Call 415-555-0134 2026-12-18", "Call [PHONE 1] 2026-12-18"],
  ["Try 415-555-0134 415-555-0199 415-555-0177 today.", "Try [PHONE 1] [PHONE 2] [PHONE 3] today."],
  ["Desk (415) 555 0134 (415) 555 0199.", "Desk [PHONE 1] [PHONE 2]."],
  ["Use +1 415 555 0134 +1 415 555 0199 now", "Use [PHONE 1] [PHONE 2] now"],
  ["On 555 0142 415-555-0134 415-555-0199.", "On [PHONE 1] [PHONE 2] [PHONE 3]."],
  ["Dial 415-555-0134 2026-12-18 415-555-0199", "Dial [PHONE 1] 2026-12-18 [PHONE 2]"],
  ["Ring 4155550134 4155550199", "Ring [PHONE 1] [PHONE 2]"],
];
for (const [text, masked] of sideBySide) {
  test(`in ${JSON.stringify(text)} every phone number is replaced, though they stand side by side`, () => {
    const made = one(text);
    assert.equal(made.text, masked);
    assert.doesNotMatch(made.text, /0134|0199|0177|0142/);
  });
}

const longRuns = [
  ["Ring 415 555 0134 415 555 0199 today.", "Ring [PHONE 1] today."],
  ["Card 1234 5678 9012 3456 7890.", "Card [PHONE 1]."],
  ["Account 12345678901234567890 is ours.", "Account [PHONE 1] is ours."],
  ["IBAN digits 1234-5678-9012-3456-7890-12 here.", "IBAN digits [PHONE 1] here."],
  ["Counts 12 34 56 78 90 12 34 56 78 here.", "Counts [PHONE 1] here."],
  ["Ring 415 555 0134 415-555-0199 415 555 0177 now.", "Ring [PHONE 1] [PHONE 2] [PHONE 3] now."],
  ["Ring 415 555 0134 2026-12-18 415 555 0199 4155550177 now.", "Ring [PHONE 1] 2026-12-18 [PHONE 2] [PHONE 3] now."],
  ["Desk (415) 555 0134 (41) 5 12345678901234567 x", "Desk [PHONE 1] [PHONE 2] x"],
  ["Ref 12345678901234567890 2026-12-18 12 34 here", "Ref [PHONE 1] 2026-12-18 12 34 here"],
];
for (const [text, masked] of longRuns) {
  test(`in ${JSON.stringify(text)} a run of 7 or more digits is masked however long it is, and only a date or a short number stays`, () => {
    const made = one(text);
    assert.equal(made.text, masked);
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

test("with any mix of digits, spaces and marks, what is left after masking holds no 7 digits in a row of marks and digits, except in a date", () => {
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pieces = ["415", "555", "0134", "12", "7", "1234567", "12345678901234567", "2026-12-18", "18.12.2026", "(415)", "+1", "-", " ", " ", " ", ".", "/", "(", ")"];
  for (let round = 0; round < 3000; round++) {
    let text = "x ";
    const count = 1 + Math.floor(rand() * 12);
    for (let i = 0; i < count; i++) text += pieces[Math.floor(rand() * pieces.length)];
    text += " y";
    const made = one(text);
    assert.equal(Mask.restore(made.text, made.entries), text);
    // What is left: in each run of digits and marks, the parts between dates hold fewer than 7 digits.
    const rest = made.text.replace(/\[PHONE \d+\]/g, "#");
    for (const run of rest.match(/[\d ()./+-]+/g) || []) {
      let count = 0;
      for (const part of run.trim().split(/\s+/)) {
        if (/^(\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{4})$/.test(part.replace(/^[-./()+]+|[-./+()]+$/g, ""))) count = 0;
        else count += part.replace(/\D/g, "").length;
        assert.ok(count < 7, JSON.stringify([text, made.text]));
      }
    }
  }
});

// ---- Listed words written with other characters ----

const NBH = "\u2011";
const variants = [
  ["a curly apostrophe", "O'Brien", "Ask O\u2019Brien today.", "O\u2019Brien"],
  ["a left curly apostrophe", "O'Brien", "Ask O\u2018Brien today.", "O\u2018Brien"],
  ["a modifier apostrophe", "O'Brien", "Ask O\u02bcBrien today.", "O\u02bcBrien"],
  ["a listed curly apostrophe and a plain one in the text", "O\u2019Brien", "Ask O'Brien today.", "O'Brien"],
  ["a composed letter listed and a decomposed one in the text", "Jos\u00e9", "Ask Jose\u0301 today.", "Jose\u0301"],
  ["a decomposed letter listed and a composed one in the text", "Jose\u0301", "Ask Jos\u00e9 today.", "Jos\u00e9"],
  ["a non-breaking hyphen", "Coca-Cola", "Ask Coca" + NBH + "Cola today.", "Coca" + NBH + "Cola"],
  ["an en dash", "Coca-Cola", "Ask Coca\u2013Cola today.", "Coca\u2013Cola"],
  ["an em dash", "Coca-Cola", "Ask Coca\u2014Cola today.", "Coca\u2014Cola"],
  ["a Unicode hyphen", "Coca-Cola", "Ask Coca\u2010Cola today.", "Coca\u2010Cola"],
  ["a minus sign", "Coca-Cola", "Ask Coca\u2212Cola today.", "Coca\u2212Cola"],
  ["a listed non-breaking hyphen and a plain one in the text", "Coca" + NBH + "Cola", "Ask Coca-Cola today.", "Coca-Cola"],
  ["a soft hyphen inside", "Dunmarrow", "Ask Dun\u00admarrow today.", "Dun\u00admarrow"],
  ["a word joiner inside", "Dunmarrow", "Ask Dun\u2060marrow today.", "Dun\u2060marrow"],
  ["a zero-width space inside", "Dunmarrow", "Ask Dun\u200bmarrow today.", "Dun\u200bmarrow"],
  ["a zero-width joiner inside", "Dunmarrow", "Ask Dun\u200dmarrow today.", "Dun\u200dmarrow"],
  ["full-width letters", "Dunmarrow", "Ask \uff24\uff55\uff4e\uff4d\uff41\uff52\uff52\uff4f\uff57 today.", "\uff24\uff55\uff4e\uff4d\uff41\uff52\uff52\uff4f\uff57"],
  ["other capitals with an accent", "\u00e9mile zola", "Ask \u00c9MILE ZOLA today.", "\u00c9MILE ZOLA"],
];
for (const [what, listed, text, original] of variants) {
  test(`a listed word is found when the text has ${what}, and exactly those characters are replaced`, () => {
    const read = Mask.parseTerms(listed);
    assert.equal(read.ok, true);
    const made = one(text, read.terms);
    assert.equal(made.text, "Ask [WORD 1] today.");
    assert.deepEqual(made.entries, [{ token: "[WORD 1]", kind: "word", original }]);
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

test("a listed word in another form is still not replaced inside a longer word", () => {
  assert.equal(one("Jose\u0301phine and Jos\u00e9phine met Jos\u00e9.", ["Jos\u00e9"]).text, "Jose\u0301phine and Jos\u00e9phine met [WORD 1].");
  assert.equal(one("Joseph met Jos\u00e9 and Jose\u0301.", ["Jose"]).text, "Joseph met Jos\u00e9 and Jose\u0301.");
  assert.equal(one("Jo\u00adann and Jo\u200bann met ann.", ["ann"]).text, "Jo\u00adann and Jo\u200bann met [WORD 1].");
});

test("the same listed word typed in two forms is listed once", () => {
  assert.deepEqual(Mask.parseTerms("O'Brien, O\u2019Brien, o\u02bcbrien").terms, ["O'Brien"]);
  assert.deepEqual(Mask.parseTerms("Jos\u00e9, Jose\u0301").terms, ["Jos\u00e9"]);
  assert.deepEqual(Mask.parseTerms("Coca-Cola, Coca\u2011Cola, Coca\u2013Cola").terms, ["Coca-Cola"]);
});

// ---- Wider patterns ----

const widerEmails = [
  "\u00e9mile@soci\u00e9t\u00e9.example",
  "jos\u00e9.garc\u00eda@ostervane.example",
  "\u7528\u6237@\u4f8b\u5b50.example",
  "\u043e\u043b\u044c\u0433\u0430@\u043f\u043e\u0447\u0442\u0430.example",
  "jose\u0301@ostervane.example",
  "a".repeat(65) + "@ostervane.example",
  "head." + "b".repeat(200) + "@ostervane.example",
  "odette@" + "c".repeat(70) + ".example",
];
for (const email of widerEmails) {
  test(`the email address ${JSON.stringify(email.slice(0, 30))} of ${email.length} characters is replaced whole`, () => {
    const made = one("Write to " + email + ", please.");
    assert.equal(made.text, "Write to [EMAIL 1], please.");
    assert.equal(made.entries[0].original, email);
  });
}

const widerPhones = ["415\u2011555\u20110134", "415\u2010555\u20100134", "415\u2013555\u20130134", "415\u2014555\u20140134", "415\u2012555\u20150134", "415/555/0134", "0171/2345678", "(0171) 23/4567", "0171-23-4567", "0171.23.4567", "12-34-5678", "2026-13-45", "1999-00-10", "31-31-2026"];
for (const phone of widerPhones) {
  test(`the number ${JSON.stringify(phone)} is replaced as a phone number`, () => {
    const made = one("Call me on " + phone + " tomorrow.");
    assert.equal(made.text, "Call me on [PHONE 1] tomorrow.");
    assert.equal(made.entries[0].original, phone);
  });
}

for (const day of ["2026-12-18", "2026.12.18", "2026/12/18", "18.12.2026", "12-18-2026", "12/18/2026", "1/2/2026", "2026-1-2", "2026\u201112\u201118"]) {
  test(`the day ${JSON.stringify(day)} is a date with a four-digit year, so it is not replaced`, () => {
    assert.equal(one("It is due on " + day + " at noon.").text, "It is due on " + day + " at noon.");
  });
}

test("a long line of digits and marks in any mix is read without hanging", () => {
  const started = Date.now();
  for (const text of ["5% ".repeat(60000), "5 ".repeat(60000) + "x", "(5) 5-".repeat(30000), "5 5% ".repeat(40000), "+1 ".repeat(60000), "a.".repeat(60000) + "@", "\u00e9".repeat(100000) + "@x", "a\u0301".repeat(60000), "1/".repeat(80000)]) {
    Mask.apply([{ n: 1, speaker: "", time: "", text }], input(), ["5 5", "a.a", "\u00e9\u00e9"]);
  }
  assert.ok(Date.now() - started < 6000);
});

// ---- Text cut by a cap ----

// A transcript whose last line holds `secret` with only its first `kept`
// characters inside the 200,000 character cap.
function capped(lead, secret, kept) {
  const head = "Dana Whitlock: ";
  const room = Transcript.LIMITS.chars - head.length - lead.length - kept;
  const words = "word ".repeat(Math.floor(room / 5)) + "x".repeat(room % 5 === 0 ? 0 : (room % 5) - 1) + (room % 5 === 0 ? "" : " ");
  return head + words + lead + secret + " and then more words that are past the cap.";
}

// What the page does with masking on: the cut turns are trimmed, then everything is masked.
function cutApply(turnsIn, given, terms, cut) {
  const trimmed = Mask.trimTurns(turnsIn, terms, cut);
  const made = Mask.apply(trimmed.turns, given, terms);
  made.trimmed = trimmed.trimmed;
  return made;
}

function cutRequest(lead, secret, kept, terms) {
  const parsed = Transcript.parse(capped(lead, secret, kept));
  assert.equal(parsed.cut, true);
  const fields = Ai.turnFields(parsed.turns, []);
  const last = fields[fields.length - 1].text;
  assert.ok(last.endsWith(lead + secret.slice(0, kept)), "the cut falls inside the secret: " + JSON.stringify(last.slice(-40)));
  const made = cutApply(fields, { callDate: "", sellers: [], crmFields: [] }, terms, [parsed.turns.length]);
  assert.equal(made.ok, true);
  return { made, body: Ai.buildBody("anthropic", "some-model", made.input, made.turns), plain: Ai.buildBody("anthropic", "some-model", { callDate: "", sellers: [], crmFields: [] }, fields) };
}

const cuts = [
  ["an email address cut after its host name", "send it to ", "jane.doe@secretcorp.example", 19, [], ["jane", "doe", "secretcorp"]],
  ["an email address cut before its @", "send it to ", "jane.doe@secretcorp.example", 6, [], ["jane"]],
  ["an email address cut after its first dot", "send it to ", "jane.doe@secretcorp.example", 23, [], ["jane", "secretcorp"]],
  ["a listed phrase cut in its second word", "about ", "Project Falcon", 11, ["Project Falcon"], ["Project", "Fal"]],
  ["a listed phrase cut between its words", "about ", "Project Falcon", 7, ["Project Falcon"], ["Project"]],
  ["a listed phrase of four words cut in its third", "about ", "Blue Harbor Trading Company", 16, ["Blue Harbor Trading Company"], ["Blue", "Harbor", "Trad"]],
  ["a listed phrase with a curly apostrophe cut in its second word", "about ", "O\u2019Brien Holdings", 11, ["O'Brien Holdings"], ["Brien", "Hol"]],
  ["a listed word cut in the middle", "about ", "Dunmarrow", 5, ["Dunmarrow"], ["Dunma"]],
  ["a phone number cut after six characters", "ring ", "415-555-0134", 6, [], ["415"]],
  ["a phone number with spaces cut near its end", "ring ", "+44 20 5550 0142", 14, [], ["+44", "5550"]],
  ["a phone number with brackets cut after the area code", "ring ", "(415) 555 0134", 9, [], ["415", "555"]],
  ["a phone number after a label cut near its end", "ring tel:", "415-555-0134", 10, [], ["415", "555"]],
];
for (const [what, lead, secret, kept, terms, parts] of cuts) {
  test(`with masking on, ${what} by the transcript cap leaves no part of it in the request`, () => {
    const { made, body, plain } = cutRequest(lead, secret, kept, terms);
    const tail = body.slice(body.lastIndexOf("word word"));
    parts.forEach((part) => assert.ok(!tail.includes(part), part + " in " + JSON.stringify(tail.slice(0, 80))));
    // The same request without masking does hold them, so the check means something.
    const plainTail = plain.slice(plain.lastIndexOf("word word"));
    parts.forEach((part) => assert.ok(plainTail.includes(part), part));
    assert.ok(made.trimmed > 0);
  });
}

test("the end of a cut turn is trimmed to whole words, and only the turn that was cut is touched", () => {
  const turnsIn = [
    { n: 1, speaker: "Dana Whitlock", time: "", text: "Write to jane.doe@secretcorp" },
    { n: 2, speaker: "Omar Vance", time: "", text: "We spoke about Project and then about jane.doe@secretcorp" },
  ];
  const made = cutApply(turnsIn, { callDate: "", sellers: [], crmFields: [] }, ["Project Falcon"], [2]);
  assert.deepEqual(made.turns.map((turn) => turn.text), ["Write to jane.doe@secretcorp", "We spoke about Project and then about"]);
  assert.equal(made.trimmed, " jane.doe@secretcorp".length);
});

test("trimming a cut end repeats until nothing unfinished is left", () => {
  assert.equal(Mask.trimCut("we met Project Falcon 415 555 01", ["Project Falcon Team"]), "we met");
  assert.equal(Mask.trimCut("we met Project Falcon on 415 555 01", []), "we met Project Falcon on");
  assert.equal(Mask.trimCut("call tel:415-555 01", []), "call tel:");
  assert.equal(Mask.trimCut("so the annual Ann", ["Ann Marlow"]), "so the annual");
  assert.equal(Mask.trimCut("we saw Ann there", ["Ann Marlow"]), "we saw");
  assert.equal(Mask.trimCut("we saw Annual there", ["Ann Marlow"]), "we saw Annual");
  assert.equal(Mask.trimCut("we saw Ann there", ["Ann"]), "we saw Ann");
  assert.equal(Mask.trimCut("word", []), "");
  assert.equal(Mask.trimCut("", []), "");
});

test("a cut turn with nothing whole left in it is not sent at all", () => {
  const made = cutApply([{ n: 1, speaker: "Dana Whitlock", time: "", text: "Hello there." }, { n: 2, speaker: "Omar Vance", time: "", text: "jane.doe@secretcorp" }], { callDate: "", sellers: [], crmFields: [] }, [], [2]);
  assert.deepEqual(made.turns.map((turn) => turn.n), [1]);
  assert.equal(made.trimmed, "jane.doe@secretcorp".length);
});

test("with no cut named, no turn is trimmed", () => {
  const given = [{ n: 1, speaker: "Dana Whitlock", time: "", text: "The last word stays whole" }];
  for (const cut of [undefined, null, [], [2]]) {
    const read = Mask.trimTurns(given, [], cut);
    assert.deepEqual(read, { turns: given, trimmed: 0 });
  }
});

// The budget on the clock is a wide one, so a busy machine does not fail
// it. What it guards is counted instead: the work done for each text is
// at most one pass over that text.
test("trimming the end of a very long turn does not hang", () => {
  const started = Date.now();
  for (const text of ["5 ".repeat(90000) + "x 5", "a ".repeat(90000), "(5) 5-".repeat(30000), "Project ".repeat(20000)]) {
    Mask.work.folded = 0;
    Mask.trimCut(text, ["Project Falcon", "5 5 5"]);
    assert.ok(Mask.work.folded <= text.length, Mask.work.folded + " characters folded for " + text.length);
  }
  assert.ok(Date.now() - started < 20000);
});

// ---- Numbers written right against other text ----

const tight = [
  ["Call.415-555-0134 now", "Call.[PHONE 1] now"],
  ["see p.4155550134 there", "see p.[PHONE 1] there"],
  ["Ring 415-555-0134ext 12", "Ring [PHONE 1]ext 12"],
  ["Ring 415-555-0134x12 today", "Ring [PHONE 1]x12 today"],
  ["Ring 415\u00ad555\u00ad0134 today", "Ring [PHONE 1] today"],
  ["Ring 415\u2060555\u20600134 today", "Ring [PHONE 1] today"],
];
for (const [text, masked] of tight) {
  test(`in ${JSON.stringify(text)} the phone number is replaced whole`, () => {
    const made = one(text);
    assert.equal(made.text, masked);
    assert.doesNotMatch(made.text, /415|555|0134/);
  });
}

for (const text of ["It was $.50 each.", "We pay $1,250,000.50 a year.", "Growth was 12345678% last year.", "Order A123456 shipped.", "Due 2026-12-18th.", "Seats: 120x."]) {
  test(`${JSON.stringify(text)} still holds no phone number`, () => {
    assert.equal(one(text).text, text);
  });
}

// ---- An address with any legal mark before its @ ----

const markedEmails = [
  "mary.o'brien@acme.example",
  "mary.o\u2019brien@acme.example",
  "john!doe@acme.example",
  "jo#hn@acme.example",
  "a=b@acme.example",
  "a/b@acme.example",
  "x$y&z*q?w^e`r{t|u}i~o@acme.example",
  "john\u2605doe@acme.example",
];
for (const email of markedEmails) {
  test(`the email address ${JSON.stringify(email)} is replaced whole, with every mark before its @, and is put back whole`, () => {
    const text = "Write to " + email + " today.";
    const made = one(text);
    assert.equal(made.text, "Write to [EMAIL 1] today.");
    assert.deepEqual(made.entries, [{ token: "[EMAIL 1]", kind: "email", original: email }]);
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

const fencedEmails = [
  ["<mary.o'brien@acme.example>", "<[EMAIL 1]>"],
  ["(mary.o'brien@acme.example)", "([EMAIL 1])"],
  ['"mary.o\'brien@acme.example"', '"[EMAIL 1]"'],
  ["\u201cmary.o'brien@acme.example\u201d", "\u201c[EMAIL 1]\u201d"],
  ["to:mary.o'brien@acme.example", "to:[EMAIL 1]"],
  ["a,mary.o'brien@acme.example", "a,[EMAIL 1]"],
  ["a;mary.o'brien@acme.example", "a;[EMAIL 1]"],
  ["[mary.o'brien@acme.example]", "[[EMAIL 1]]"],
];
for (const [text, masked] of fencedEmails) {
  test(`in ${JSON.stringify(text)} the address ends at the mark that cannot be part of it`, () => {
    const made = one(text);
    assert.equal(made.text, masked);
    assert.equal(made.entries[0].original, "mary.o'brien@acme.example");
  });
}

test("an underscore in the host of an address does not end it", () => {
  const made = one("Write to john@my_host.example today.");
  assert.equal(made.text, "Write to [EMAIL 1] today.");
  assert.equal(made.entries[0].original, "john@my_host.example");
});

// ---- A number is never left half replaced ----

const wholeNumbers = [
  ["Ring x415 555 0134 now", "Ring x[PHONE 1] now"],
  ["Ring Tel415-555-0134 now", "Ring Tel[PHONE 1] now"],
  ["Ring x4155550134 now", "Ring x[PHONE 1] now"],
  ["Ring @4155550134 now", "Ring @[PHONE 1] now"],
  ["Ring \u00a3415 555 0134 now", "Ring \u00a3[PHONE 1] now"],
  ["Ring $415-555-0134 now", "Ring $[PHONE 1] now"],
  ["Ring 415-555-0134,415-555-0199 now", "Ring [PHONE 1],[PHONE 2] now"],
  ["Ring 4155550134,4155550199 now", "Ring [PHONE 1],[PHONE 2] now"],
  ["Ring 415-555-0134, 415-555-0199 now", "Ring [PHONE 1], [PHONE 2] now"],
  ["Ring 415,555,0134 now", "Ring [PHONE 1] now"],
  ["Ring 1,415 555 0134 now", "Ring [PHONE 1] now"],
  ["Ring 415\u00a0555\u00a00134 now", "Ring [PHONE 1] now"],
  ["Ring 415 555 0134 50% now", "Ring [PHONE 1]% now"],
  ["Paid $1250000 5550142 now", "Paid $[PHONE 1] [PHONE 2] now"],
];
for (const [text, masked] of wholeNumbers) {
  test(`in ${JSON.stringify(text)} the whole number is replaced, its first digits too`, () => {
    const made = one(text);
    assert.equal(made.text, masked);
    assert.doesNotMatch(made.text, /\d{3}/);
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

// Each kind of figure that stays, beside the nearest thing that does not.
const figureEdges = [
  ["digits in groups of three with commas", "We have 1,200,000 records.", "We have 1,200,0000 records.", "We have [PHONE 1] records."],
  ["groups of three with commas and a decimal part", "It came to 1,234,567,890.5512 in all.", "It came to 12,34,567 in all.", "It came to [PHONE 1] in all."],
  ["an amount right after a dollar sign", "They quoted $1250000 a year.", "They quoted $ 1250000 a year.", "They quoted $ [PHONE 1] a year."],
  ["an amount right after a euro sign", "They quoted \u20ac1250000 a year.", "They quoted 1250000 a year.", "They quoted [PHONE 1] a year."],
  ["an amount right after a pound sign", "They quoted \u00a31250000.75 a year.", "They quoted \u00a31250000 75 a year.", "They quoted \u00a3[PHONE 1] a year."],
  ["an amount right after a yen sign", "They quoted \u00a51250000 a year.", "They quoted \u00a5125-0000 a year.", "They quoted \u00a5[PHONE 1] a year."],
  ["an amount right after a rupee sign", "They quoted \u20b91250000 a year.", "They quoted \u20b9(125)0000 a year.", "They quoted \u20b9[PHONE 1] a year."],
  ["an amount right after a won sign", "They quoted \u20a91250000 a year.", "They quoted \u20a9125/0000 a year.", "They quoted \u20a9[PHONE 1] a year."],
  ["a share right before a percent sign", "Growth was 12345678% last year.", "Growth was 12345678 % last year.", "Growth was [PHONE 1] % last year."],
  ["a share with a decimal part right before a percent sign", "Growth was 1234567.125% last year.", "Growth was 1234567.125 last year.", "Growth was [PHONE 1] last year."],
  ["digits, one dot and two digits", "It came to 1250000.50 in all.", "It came to 1250000.505 in all.", "It came to [PHONE 1] in all."],
  ["digits, one dot and one digit", "It came to 1250000.5 in all.", "It came to 555.0142 in all.", "It came to [PHONE 1] in all."],
  ["fewer than 7 digits right after a letter", "Order A123456 shipped.", "Order A1234567 shipped.", "Order A[PHONE 1] shipped."],
  ["fewer than 7 digits right after a letter, with marks", "Order Ref12-34-56 shipped.", "Order Ref12-34-567 shipped.", "Order Ref[PHONE 1] shipped."],
];
for (const [what, stays, text, masked] of figureEdges) {
  test(`${what} stay as written in ${JSON.stringify(stays)}, and ${JSON.stringify(text)} one step away is replaced whole`, () => {
    assert.equal(one(stays).text, stays);
    const made = one(text);
    assert.equal(made.text, masked);
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

test("with a letter, a currency sign, an @ or a comma right before any mix of digits and marks, nothing of a replaced number is left behind", () => {
  let seed = 11;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const leads = ["x", "Tel", "$", "\u00a3", "\u20ac", "@", "a,", "7,", ".", "#", "(", ""];
  const pieces = ["415", "555", "0134", "12", "7", "1234567", "(415)", "+1", "-", " ", " ", ".", "/", ",", ","];
  for (let round = 0; round < 4000; round++) {
    let body = "";
    const count = 1 + Math.floor(rand() * 8);
    for (let i = 0; i < count; i++) body += pieces[Math.floor(rand() * pieces.length)];
    const text = "say " + leads[Math.floor(rand() * leads.length)] + body + " y";
    const made = one(text);
    assert.equal(Mask.restore(made.text, made.entries), text);
    if (!made.text.includes("[PHONE")) continue;
    // In each run of digits and marks, up to a comma with a space beside it, either every digit is replaced or none is.
    for (const run of made.text.replace(/\[PHONE \d+\]/g, "~").match(/[\d ()./+,~-]+/g) || []) {
      for (const part of run.split(/[^\d~]*(?:,[^\d~]*\s|\s[^\d~]*,)[^\d~]*/)) assert.ok(!(part.includes("~") && /\d/.test(part)), JSON.stringify([text, made.text]));
    }
  }
});

// ---- Characters that show nothing ----

const unseen = [0xad, 0x34f, 0x61c, 0x115f, 0x1160, 0x180b, 0x180c, 0x180d, 0x180e, 0x180f, 0x200b, 0x200d, 0x2060, 0x206a, 0x206f, 0x3164, 0xfe00, 0xfe0f, 0xfeff, 0xffa0, 0xe0000, 0xe0041, 0xe007f, 0xe0100, 0xe01ef];
for (const code of unseen) {
  const mark = String.fromCodePoint(code);
  const name = "U+" + code.toString(16).toUpperCase().padStart(4, "0");
  test(`the unseen character ${name} inside a number, a listed word or an address hides none of it`, () => {
    const phone = one("Ring 415" + mark + "555" + mark + "0111 now");
    assert.equal(phone.text, "Ring [PHONE 1] now");
    const word = one("Ask Ac" + mark + "me and Dun" + mark + "marrow today.", ["Acme", "Dunmarrow"]);
    assert.equal(word.text, "Ask [WORD 1] and [WORD 2] today.");
    assert.equal(word.entries[0].original, "Ac" + mark + "me");
    const email = one("Write to jo" + mark + "hn@ac" + mark + "me.example today.");
    assert.equal(email.text, "Write to [EMAIL 1] today.");
    assert.equal(email.entries[0].original, "jo" + mark + "hn@ac" + mark + "me.example");
  });
}

// ---- Listed words in text written without spaces ----

const unspaced = [
  ["a Japanese name before more Japanese", "\u7530\u4e2d", "\u7530\u4e2d\u3055\u3093\u306f\u6765\u307e\u3059", "[WORD 1]\u3055\u3093\u306f\u6765\u307e\u3059"],
  ["a Japanese name inside a line", "\u7530\u4e2d", "\u660e\u65e5\u7530\u4e2d\u304c\u6765\u307e\u3059", "\u660e\u65e5[WORD 1]\u304c\u6765\u307e\u3059"],
  ["a Latin word inside Chinese", "Acme", "\u6211\u4eec\u548cAcme\u5408\u4f5c", "\u6211\u4eec\u548c[WORD 1]\u5408\u4f5c"],
  ["a Latin word before a Japanese suffix", "Acme", "Acme\u793e\u3068\u8a71\u3059", "[WORD 1]\u793e\u3068\u8a71\u3059"],
  ["a Korean name before a particle", "\uae40\ucca0\uc218", "\uae40\ucca0\uc218\ub294 \uc654\ub2e4", "[WORD 1]\ub294 \uc654\ub2e4"],
  ["a Chinese name right against a Latin word", "\u7530\u4e2d", "CEO\u7530\u4e2dsan", "CEO[WORD 1]san"],
];
for (const [what, listed, text, masked] of unspaced) {
  test(`${what} is found though no space stands beside it`, () => {
    const read = Mask.parseTerms(listed);
    assert.equal(read.ok, true);
    const made = one(text, read.terms);
    assert.equal(made.text, masked);
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

test("a listed word in a script with spaces is still not replaced inside a longer word of such a script", () => {
  assert.equal(one("Acmes and Acme\u0434 and 2Acme and Acme2, not Acme.", ["Acme"]).text, "Acmes and Acme\u0434 and 2Acme and Acme2, not [WORD 1].");
  assert.equal(one("\u0410\u043d\u043d\u0430\u043b\u044b, not \u0410\u043d\u043d\u0430.", ["\u0410\u043d\u043d\u0430"]).text, "\u0410\u043d\u043d\u0430\u043b\u044b, not [WORD 1].");
});

// ---- Brackets ----

const bracketed = [
  ["It is due (2026-12-18) then.", "It is due (2026-12-18) then."],
  ["It is due (18.12.2026).", "It is due (18.12.2026)."],
  ["It is due +2026-12-18 then.", "It is due +2026-12-18 then."],
  ["Due (2026-12-18, 415-555-0134) then.", "Due (2026-12-18, [PHONE 1]) then."],
  ["Ring (415-555-0134) now.", "Ring [PHONE 1] now."],
  ["Ring (415) 555-0134 now.", "Ring [PHONE 1] now."],
  ["Ring 415 555 (0134) now.", "Ring [PHONE 1] now."],
  ["Ring (2026-12-18 415 555 0134) now.", "Ring (2026-12-18 [PHONE 1]) now."],
];
for (const [text, masked] of bracketed) {
  test(`in ${JSON.stringify(text)} a date in brackets stays, and no bracket is left without its pair`, () => {
    const made = one(text);
    assert.equal(made.text, masked);
    const count = (mark) => made.text.replace(/\[(?:PHONE|EMAIL|WORD) \d+\]/g, "").split(mark).length - 1;
    assert.equal(count("("), count(")"));
    assert.equal(Mask.restore(made.text, made.entries), text);
  });
}

test("an opening bracket that nothing closes is left outside the placeholder", () => {
  assert.equal(one("Ring (415-555-0134 now.").text, "Ring ([PHONE 1] now.");
  assert.equal(one("Ring +(415-555-0134 now.").text, "Ring +([PHONE 1] now.");
});

// ---- A number broken across turns ----

const lines = (texts) => texts.map((text, index) => ({ n: index + 1, speaker: "", time: "", text }));
const none = { callDate: "", sellers: [], crmFields: [] };
const broken = [
  [["415 555", "0134"], ["[PHONE 1]", "[PHONE 2]"]],
  [["My number is 415 555", "0134 and that is all."], ["My number is [PHONE 1]", "[PHONE 2] and that is all."]],
  [["Ring 415-", "555-", "0134 today"], ["Ring [PHONE 1]", "[PHONE 2]", "[PHONE 3] today"]],
  [["Ring +1 (415)", "555 0134."], ["Ring [PHONE 1]", "[PHONE 2]."]],
  [["It is 415 555 0134", "0199 for the desk"], ["It is [PHONE 1]", "[PHONE 2] for the desk"]],
  [["We close in 2026", "and have 415 seats"], ["We close in 2026", "and have 415 seats"]],
  [["It is due 2026-12-18", "12 seats then"], ["It is due 2026-12-18", "12 seats then"]],
  [["We have 120", "5 of them new"], ["We have 120", "5 of them new"]],
  [["They pay $1,250,000", "a year"], ["They pay $1,250,000", "a year"]],
];
for (const [texts, masked] of broken) {
  test(`the turns ${JSON.stringify(texts)} are masked as ${JSON.stringify(masked)}: a number broken over lines is replaced on each`, () => {
    const made = Mask.apply(lines(texts), none, []);
    assert.equal(made.ok, true);
    assert.deepEqual(made.turns.map((turn) => turn.text), masked);
    assert.deepEqual(Mask.restore(made.turns, made.entries).map((turn) => turn.text), texts);
  });
}

test("a number typed on two lines of a transcript with no speaker names is in neither turn that is sent", () => {
  const parsed = Transcript.parse("Thanks for the time today.\nYou can reach me on 415 555\n0134 after lunch.\nGoodbye.");
  assert.equal(parsed.format, "plain");
  const made = Mask.apply(Ai.turnFields(parsed.turns, []), none, []);
  const body = Ai.buildBody("anthropic", "some-model", made.input, made.turns);
  for (const secret of ["415", "555", "0134"]) assert.ok(!body.includes(secret), secret);
});

test("many turns of digits alone are read together without hanging", () => {
  const started = Date.now();
  const made = Mask.apply(lines(Array.from({ length: 2000 }, () => "5 5")), none, []);
  assert.ok(made.turns.every((turn) => turn.text === "[PHONE 1]"));
  assert.ok(Date.now() - started < 20000);
});

// ---- The cost of trimming a cut end ----

test("trimming a cut end puts the text into its compared form once, however many words are taken off", () => {
  const cases = [
    ["Project ".repeat(20000), ["Project Falcon"]],
    ["a ".repeat(100000), ["a b"]],
    ["Blue Harbor ".repeat(15000), ["Blue Harbor Trading Company", "Harbor Blue Line"]],
  ];
  for (const [text, terms] of cases) {
    Mask.work.folded = 0;
    assert.equal(Mask.trimCut(text, terms), "");
    assert.ok(Mask.work.folded <= text.length, Mask.work.folded + " characters folded for " + text.length);
  }
});
