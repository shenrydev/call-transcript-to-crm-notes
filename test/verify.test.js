// Tests for the quote check: a quote passes only if it is a piece of one
// turn that was sent.
const test = require("node:test");
const assert = require("node:assert/strict");
const Verify = require("../verify.js");

const turns = [
  { n: 1, speaker: "Maren Solvik", time: "00:00:05", text: "Thanks for making time, Odette." },
  { n: 4, speaker: "Odette Farnsby", time: "00:03:09", text: "We have a budget of $45,000 for the first year, but honestly I\u2019m worried that is \u201ctoo expensive\u201d once training is added." },
  { n: 9, speaker: "", time: "", text: "I'll send the proposal by next Thursday." },
];
const prepared = Verify.prepare(turns);
const check = (quote) => Verify.check(quote, prepared);

test("a quote copied word for word is found, in the turn that holds it", () => {
  assert.deepEqual(check("I'll send the proposal by next Thursday."), { found: true, turn: 2, reason: "" });
  assert.deepEqual(check("We have a budget of $45,000 for the first year"), { found: true, turn: 1, reason: "" });
});

for (const [name, quote] of [
  ["capitals", "WE HAVE A BUDGET OF $45,000"],
  ["extra spaces", "We   have a  budget of $45,000"],
  ["a line break", "We have a budget\nof $45,000"],
  ["a tab and a non-breaking space", "We have\ta\u00a0budget of $45,000"],
  ["straight quote marks for curly ones", 'I\'m worried that is "too expensive" once'],
  ["curly quote marks for straight ones", "I\u2019ll send the proposal"],
  ["quote marks around it", '"We have a budget of $45,000"'],
  ["dots at either end", "...a budget of $45,000 for the first year..."],
  ["an ellipsis character at the end", "a budget of $45,000 for the first\u2026"],
  ["a zero-width space inside", "We have a\u200b budget of $45,000"],
]) {
  test(`a quote that differs only by ${name} is found`, () => {
    assert.equal(check(quote).found, true);
  });
}

for (const [name, quote] of [
  ["a changed number", "We have a budget of $54,000 for the first year"],
  ["a changed word", "We have a budget of $45,000 for the second year"],
  ["a dropped word", "We have budget of $45,000"],
  ["an added word", "We definitely have a budget of $45,000"],
  ["words from two turns joined", "Thanks for making time, Odette. We have a budget"],
  ["dots standing for words in the middle", "We have a budget ... once training is added"],
  ["the speaker name put in front", "Odette Farnsby: We have a budget of $45,000"],
  ["a made-up line", "We signed with a rival last week."],
  ["a pattern", "We have a budget of .* year"],
]) {
  test(`a quote with ${name} is not found`, () => {
    assert.deepEqual(check(quote), { found: false, turn: -1, reason: Verify.REASONS.missing });
  });
}

test("a quote under 8 characters is too short to check and fails", () => {
  assert.equal(Verify.MIN_CHARS, 8);
  assert.deepEqual(check("budget"), { found: false, turn: -1, reason: Verify.REASONS.short });
  assert.deepEqual(check('"Thanks"'), { found: false, turn: -1, reason: Verify.REASONS.short });
  assert.equal(check("a budget").found, true);
});

for (const value of ["", "   ", '""', "...", null, undefined]) {
  test(`an empty quote (${JSON.stringify(value)}) fails with its own reason`, () => {
    assert.deepEqual(check(value), { found: false, turn: -1, reason: Verify.REASONS.empty });
  });
}

test("a quote said in two turns is placed in the first", () => {
  const twice = Verify.prepare([{ n: 1, speaker: "A", time: "", text: "we need 85 seats" }, { n: 2, speaker: "B", time: "", text: "yes, we need 85 seats" }]);
  assert.equal(Verify.check("we need 85 seats", twice).turn, 0);
});

test("the prepared turns keep the number, the speaker and the time of each turn", () => {
  assert.deepEqual(prepared.map((turn) => [turn.n, turn.speaker, turn.time]), [[1, "Maren Solvik", "00:00:05"], [4, "Odette Farnsby", "00:03:09"], [9, "", ""]]);
});

test("nothing is found when no turns were sent", () => {
  for (const value of [[], null, undefined, "text", 4]) assert.equal(Verify.check("We have a budget", Verify.prepare(value)).found, false);
});

test("turns of the wrong kind are read as empty and do not throw", () => {
  const odd = Verify.prepare([null, 4, "x", {}, { text: null }, { text: ["a budget of"] }]);
  assert.equal(odd.length, 6);
  assert.equal(Verify.check("nothing here at all", odd).found, false);
});

test("a name passes when it is said in a turn or is the name of a speaker", () => {
  assert.equal(Verify.mentions("Odette", prepared), true);
  assert.equal(Verify.mentions("maren solvik", prepared), true);
  assert.equal(Verify.mentions("Rosalind Achterberg", prepared), false);
  assert.equal(Verify.mentions("", prepared), false);
  assert.equal(Verify.mentions("O", prepared), false);
  assert.equal(Verify.mentions(null, prepared), false);
});

test("the reasons name the transcript", () => {
  assert.equal(Verify.REASONS.missing, "Not found in the transcript.");
});

test("a very long quote against a very long turn is checked without delay", () => {
  const started = Date.now();
  const long = Verify.prepare([{ n: 1, speaker: "A", time: "", text: "ab ".repeat(60000) }]);
  for (let i = 0; i < 50; i++) Verify.check("ab ".repeat(100) + "x", long);
  assert.ok(Date.now() - started < 3000);
});

// ---- Whole words only ----

const edges = Verify.prepare([
  { n: 1, speaker: "Art Planner", time: "", text: "We're unable to sign this quarter, so let's start planning." },
  { n: 2, speaker: "Zo\u00eb", time: "", text: "Caf\u00e9s need 85 seats (able to sign this quarter) and 1250 logins." },
  { n: 3, speaker: "", time: "", text: "unable to pay, but able to pay later" },
]);

test("a quote that starts in the middle of a word is not found", () => {
  const first = Verify.prepare([{ n: 1, speaker: "A", time: "", text: "We're unable to sign this quarter" }]);
  assert.deepEqual(Verify.check("able to sign this quarter", first), { found: false, turn: -1, reason: Verify.REASONS.missing });
  assert.equal(Verify.check("unable to sign this quarter", first).found, true);
});

test("a quote that ends in the middle of a word or a number is not found", () => {
  assert.equal(Verify.check("unable to sign this quart", edges).found, false);
  assert.equal(Verify.check("need 85 seats (able to sign this quarter) and 125", edges).found, false);
  assert.equal(Verify.check("need 85 seats (able to sign this quarter) and 1250", edges).found, true);
});

test("a quote that starts after an accented letter or a digit is not found", () => {
  assert.equal(Verify.check("s need 85 seats", edges).found, false);
  assert.equal(Verify.check("5 seats (able to sign", edges).found, false);
  assert.equal(Verify.check("85 seats (able to sign", edges).found, true);
});

test("a quote is found at a later place when the first place is inside a word", () => {
  // The first "able to sign this quarter" is inside "unable"; the one in turn 2 stands alone.
  assert.deepEqual(Verify.check("able to sign this quarter", edges), { found: true, turn: 1, reason: "" });
  assert.deepEqual(Verify.check("able to pay", edges), { found: true, turn: 2, reason: "" });
});

test("a quote that runs from the first character to the last of a turn is found", () => {
  assert.equal(Verify.check("unable to pay, but able to pay later", edges).found, true);
});

test("a name is found only as whole words, in a turn or as a speaker", () => {
  assert.equal(Verify.mentions("Art", Verify.prepare([{ n: 1, speaker: "A", time: "", text: "let's start" }])), false);
  assert.equal(Verify.mentions("Ann", Verify.prepare([{ n: 1, speaker: "A", time: "", text: "we are planning" }])), false);
  assert.equal(Verify.mentions("Ann", Verify.prepare([{ n: 1, speaker: "Joanne Roe", time: "", text: "hello" }])), false);
  assert.equal(Verify.mentions("Art", edges), true);
  assert.equal(Verify.mentions("Planner", edges), true);
  assert.equal(Verify.mentions("Plan", edges), false);
  assert.equal(Verify.mentions("Zo", edges), false);
  assert.equal(Verify.mentions("Zo\u00eb", edges), true);
  assert.equal(Verify.mentions("Ann", Verify.prepare([{ n: 1, speaker: "A", time: "", text: "Thanks, Ann. Ann's team is planning." }])), true);
});

test("a string of one repeated letter is checked without delay", () => {
  const started = Date.now();
  const long = Verify.prepare([{ n: 1, speaker: "A", time: "", text: "a".repeat(150000) }]);
  for (let i = 0; i < 5; i++) assert.equal(Verify.check("a".repeat(40), long).found, false);
  assert.ok(Date.now() - started < 3000);
});
