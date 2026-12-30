// Tests for the follow-up email draft: fixed wording plus lines of the
// transcript, and nothing a model wrote.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Transcript = require("../transcript.js");
const Dates = require("../dates.js");
const Extract = require("../extract.js");
const Verify = require("../verify.js");
const Notes = require("../notes.js");
const FollowUp = require("../followup.js");
const Sample = require("../sample.js");

const lines = (...parts) => parts.join("\n");
const parsed = Transcript.parse(Sample.TRANSCRIPT);
const input = { title: Sample.TITLE, callDate: Sample.CALL_DATE, sellers: Sample.SELLERS };
const FIELDS = Extract.defaultFields();
function rulesDraft(text, options) {
  const read = Transcript.parse(text);
  const opts = Object.assign({ callDate: "2026-12-15", sellers: [], words: Extract.defaultWords(), fields: FIELDS }, options || {});
  return FollowUp.fromRules(Extract.extract(read, opts, Dates), opts.callDate);
}
const example = rulesDraft(Sample.TRANSCRIPT, { sellers: Sample.SELLERS });

// What a model wrote, none of which may reach the draft.
const MODEL = {
  summary: "MODEL-SUMMARY a discovery call",
  step: "MODEL-STEP send the integration guide",
  owner: "MODEL-OWNER Bartholomew Quist",
  due: "MODEL-DUE 2031-01-01",
  question: "MODEL-QUESTION how long does approval take?",
  objection: "MODEL-OBJECTION price",
  role: "MODEL-ROLE chief of everything",
  value: "MODEL-VALUE 45k",
};
const MADE_UP = "We will sign the order form before the holidays.";
function reply(extra) {
  return Object.assign(
    {
      summary: MODEL.summary,
      steps: [
        { step: MODEL.step, owner: MODEL.owner, due: MODEL.due, quote: "I'll send the integration guide and a sample export by Friday." },
        { step: MODEL.step + " two", owner: MODEL.owner, due: MODEL.due, quote: MADE_UP },
      ],
      objections: [{ objection: MODEL.objection, quote: "honestly I'm worried that is too expensive once training is added" }],
      people: [{ name: "Rosalind Achterberg", role: MODEL.role }],
      numbers: [{ label: "Budget", value: MODEL.value, quote: "We have a budget of $45,000 for the first year" }],
      fields: [{ field: "Budget stated", value: MODEL.value, quote: "We have a budget of $45,000 for the first year" }],
      questions: [MODEL.question],
    },
    extra || {}
  );
}
function aiDraft(extra, sent, context) {
  const turns = sent || parsed.turns;
  return FollowUp.fromAi(Notes.fromAi(input, reply(extra), turns, Verify, FIELDS), turns, context || input, Verify, Extract, Dates);
}
const noModelWords = (text) => Object.keys(MODEL).forEach((name) => assert.ok(!text.includes(MODEL[name].slice(0, 12)), name));

// ---- The rules-only draft ----

test("the example gives the draft the README shows", () => {
  assert.equal(
    example.text,
    lines(
      "Subject: Follow-up from our call on 2026-12-15",
      "",
      "Hello [Name],",
      "",
      "Thank you for your time on our call on 2026-12-15. Below are the next steps and the open questions, quoted as they were said on the call.",
      "",
      "Next steps:",
      '1. Owner: Ibrahim Castellane. Due: 2026-12-18. Said on the call: "I\'ll send the integration guide and a sample export by Friday."',
      '2. Owner: Odette Farnsby. Due: not stated. Said on the call: "I\'m not sure, let me get back to you."',
      '3. Owner: Maren Solvik. Due: not stated. Said on the call: "I\'ll check with our security team and get back to you."',
      '4. Owner: Maren Solvik. Due: 2026-12-24. Said on the call: "I\'ll send the proposal with both seat counts by next Thursday, and we will set up a technical session with Kwame in two weeks."',
      '5. Owner: Odette Farnsby. Due: 2026-12-16. Said on the call: "I will introduce you to Rosalind by email tomorrow."',
      "",
      "Open questions:",
      '1. Asked by Maren Solvik: "How long does her approval take?"',
      '2. Asked by Kwame Lindqvist: "What happens to our data if we cancel?"',
      "",
      "Please reply if anything here is wrong or missing.",
      "",
      "Best regards,",
      "[Your name]",
      ""
    )
  );
  assert.equal(example.steps.length, 5);
  assert.equal(example.questions.length, 2);
  assert.equal(example.empty, false);
  assert.equal(example.note, FollowUp.RULES_NOTE);
});

test("the greeting and the sign-off are neutral placeholders, and no name from the call is put in them", () => {
  assert.equal(example.greeting, "Hello [Name],");
  assert.equal(example.signOff, "Best regards,");
  assert.equal(example.name, "[Your name]");
  assert.equal(example.text.match(/\[Name\]/g).length, 1);
  assert.equal(example.text.match(/\[Your name\]/g).length, 1);
});

test("every step line of the rules-only draft is a line of the transcript, with who said it", () => {
  const texts = parsed.turns.map((turn) => turn.text);
  example.steps.concat(example.questions).forEach((line) => {
    const quote = line.slice(line.indexOf('"') + 1, line.lastIndexOf('"'));
    const turn = parsed.turns.find((item) => item.text.includes(quote));
    assert.ok(turn, line);
    assert.ok(line.includes(turn.speaker), line);
  });
  assert.equal(texts.length, 25);
});

test("with no call date the subject and the first line leave the date out, and a weekday is shown as said", () => {
  const draft = rulesDraft("Ann Roe: I'll send the guide by Friday.", { callDate: "" });
  assert.equal(draft.subject, "Follow-up from our call");
  assert.match(draft.text, /^Subject: Follow-up from our call\n\nHello \[Name\],\n\nThank you for your time on our call\. Below/);
  assert.match(draft.text, /1\. Owner: Ann Roe\. Due: said as "by Friday"\. Said on the call: "I'll send the guide by Friday\."/);
});

test("a call date of the wrong shape is left out of the draft", () => {
  for (const value of ["tomorrow", "2026-12-15\nBcc: x@evil.example", "12/15/2026", null, 5, {}]) {
    const draft = FollowUp.build({ callDate: value, steps: [{ text: "I'll send it.", owner: "Ann Roe" }] });
    assert.equal(draft.subject, "Follow-up from our call", JSON.stringify(value));
    assert.ok(!draft.text.includes("Bcc"));
  }
});

test("a span of time is given as the rules worked it out", () => {
  const draft = rulesDraft("Ann Roe: We will set up the session next week.");
  assert.match(draft.steps[0], /Due: week starting 2026-12-21\./);
});

test("a line with no speaker name is given to an unknown speaker", () => {
  const draft = rulesDraft("i will send the guide tomorrow");
  assert.match(draft.steps[0], /^Owner: Unknown speaker\. Due: 2026-12-16\./);
});

test("with next steps and no open question, the questions part is left out", () => {
  const draft = rulesDraft("Ann Roe: I'll send the guide.");
  assert.ok(!draft.text.includes("Open questions:"));
  assert.equal(draft.steps.length, 1);
});

test("with open questions and no next step, the draft says no next step was found", () => {
  const draft = rulesDraft(lines("Ann Roe: What does it cost?", "Bo Lim: Not sure."), { words: { commitment: ["zzzz"], objection: ["zzzz"], lookFor: [] } });
  assert.match(draft.text, /Next steps:\nNo next step was found in the transcript\.\n\nOpen questions:\n1\. Asked by Ann Roe: "What does it cost\?"/);
});

test("with nothing to draft from, the draft is empty and says why", () => {
  for (const draft of [rulesDraft(""), rulesDraft("Ann Roe: Hello.\nBo Lim: Hello."), FollowUp.fromRules(null, ""), FollowUp.fromRules({}, ""), FollowUp.build(null), FollowUp.build({ steps: "x", questions: 4 })]) {
    assert.equal(draft.empty, true);
    assert.equal(draft.text, "");
    assert.equal(draft.note, FollowUp.EMPTY_NOTE);
  }
});

test("the same line is listed once", () => {
  const draft = FollowUp.build({ steps: [{ text: "I'll send it.", owner: "Ann Roe" }, { text: "I'll send it.", owner: "Ann Roe" }], questions: [{ text: "Why?", speaker: "Bo" }, { text: "Why?", speaker: "Bo" }] });
  assert.equal(draft.steps.length, 1);
  assert.equal(draft.questions.length, 1);
});

test("the draft holds at most 40 next steps and 20 open questions", () => {
  const steps = [];
  const questions = [];
  for (let i = 0; i < 60; i++) steps.push({ text: "I'll send item " + i, owner: "Ann Roe" }), questions.push({ text: "What about item " + i + "?", speaker: "Bo Lim" });
  const draft = FollowUp.build({ steps, questions });
  assert.deepEqual([draft.steps.length, draft.questions.length], [40, 20]);
  assert.deepEqual([FollowUp.LIMITS.steps, FollowUp.LIMITS.questions], [40, 20]);
});

test("values of the wrong kind in a step or a question are skipped and do not throw", () => {
  const draft = FollowUp.build({ callDate: "2026-12-15", steps: [null, 4, "x", {}, { text: null }, { text: ["I'll send it."], owner: {}, due: [] }], questions: [null, {}, { text: 5, speaker: null }] });
  assert.equal(draft.steps.length, 1);
  assert.equal(draft.questions.length, 1);
});

// ---- Hostile text ----

test("a line break, a control character or a direction mark in a line cannot add a line to the draft", () => {
  const draft = FollowUp.build({
    callDate: "2026-12-15",
    steps: [{ text: "I'll send it.\r\nBcc: everyone@evil.example\u2028Subject: changed\u0000\u202e", owner: "Ann\nTo: x@evil.example", due: "2026-12-18\nCc: y", dueText: "" }],
    questions: [{ text: "Why?\n\nBest regards,\nSomeone else", speaker: "Bo\rLim" }],
  });
  const all = draft.text.split("\n");
  assert.equal(all.length, 17);
  assert.equal(all.filter((line) => /^(Subject|Bcc|Cc|To):/.test(line)).length, 1);
  assert.equal(all[0], "Subject: Follow-up from our call on 2026-12-15");
  assert.doesNotMatch(draft.text, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e]/);
  assert.equal(draft.text.match(/Best regards,/g).length, 2);
  assert.equal(all[all.length - 3], "Best regards,");
});

test("markup, a link and a formula said on a call stay plain text in the draft", () => {
  const said = 'I\'ll send <img src=x onerror=alert(1)> and [a link](https://evil.example) and =HYPERLINK("x") tomorrow.';
  const draft = rulesDraft("Ann Roe: " + said);
  assert.ok(draft.text.includes('Said on the call: "' + said + '"'));
});

test("a very long line is cut, on a whole character", () => {
  const draft = FollowUp.build({ steps: [{ text: "I'll send " + "\ud83d\ude00".repeat(400), owner: "A".repeat(200), due: "D".repeat(200) }] });
  assert.ok(draft.steps[0].length < 300 + 60 + 60 + 80);
  assert.doesNotMatch(draft.steps[0], /[\ud800-\udbff](?![\udc00-\udfff])/);
  assert.match(draft.steps[0], /\.\.\."$/);
});

// ---- The AI draft ----

test("the AI draft uses only the next step whose quote was found, as the line from the transcript", () => {
  const draft = aiDraft();
  assert.equal(draft.steps.length, 1);
  assert.equal(draft.steps[0], 'Owner: Ibrahim Castellane. Due: 2026-12-18. Said on the call: "I\'ll send the integration guide and a sample export by Friday."');
  assert.equal(draft.note, FollowUp.AI_NOTE);
});

test("a next step with a made-up quote never reaches the draft", () => {
  const draft = aiDraft();
  assert.ok(!draft.text.includes(MADE_UP));
  assert.ok(!draft.text.includes("order form"));
  assert.ok(!draft.text.includes("holidays"));
});

test("nothing the model wrote reaches the draft: not its steps, owners, due dates, summary, questions, roles or values", () => {
  const draft = aiDraft();
  noModelWords(draft.text);
  noModelWords(JSON.stringify(draft));
});

test("the owner is the speaker of the line and the due date comes from the date rules, whatever the model said", () => {
  const draft = aiDraft({ steps: [{ step: MODEL.step, owner: "Odette Farnsby", due: "2099-01-01", quote: "I'll send the proposal with both seat counts by next Thursday" }] });
  assert.equal(draft.steps.length, 1);
  assert.match(draft.steps[0], /^Owner: Maren Solvik\. Due: 2026-12-24\. Said on the call: "I'll send the proposal with both seat counts by next Thursday, and we will set up a technical session with Kwame in two weeks\."$/);
  assert.ok(!draft.text.includes("2099"));
});

test("a quote in other capitals, spacing or quote marks is replaced by the words of the transcript", () => {
  const draft = aiDraft({ steps: [{ step: MODEL.step, owner: "", due: "", quote: "  i\u2019LL   SEND the integration\nGUIDE and a sample export  " }] });
  assert.equal(draft.steps[0], 'Owner: Ibrahim Castellane. Due: 2026-12-18. Said on the call: "I\'ll send the integration guide and a sample export by Friday."');
  assert.ok(!draft.text.includes("SEND"));
  assert.ok(!draft.text.includes("\u2019"));
});

test("a quote that is a piece of a longer word is not found, so it never reaches the draft", () => {
  const sent = [{ n: 1, speaker: "Ann Roe", time: "", text: "We're unable to sign this quarter." }];
  const draft = aiDraft({ steps: [{ step: "Sign", owner: "Ann Roe", due: "", quote: "able to sign this quarter" }] }, sent);
  assert.equal(draft.steps.length, 0);
  assert.ok(!draft.text.includes("able to sign"));
});

test("a quote across two sentences gives both sentences, as they stand", () => {
  const sent = [{ n: 1, speaker: "Ann Roe", time: "", text: "Good call. I'll send the guide. Then we meet on Friday. Thanks all." }];
  const draft = aiDraft({ steps: [{ step: "x", owner: "", due: "", quote: "send the guide. Then we meet" }] }, sent);
  assert.equal(draft.steps[0], 'Owner: Ann Roe. Due: 2026-12-18. Said on the call: "I\'ll send the guide. Then we meet on Friday."');
});

test("a quote is only looked for in the turns that were sent", () => {
  const sent = parsed.turns.filter((turn) => turn.n !== 8);
  const draft = aiDraft(undefined, sent);
  assert.equal(draft.steps.length, 0);
  assert.ok(!draft.text.includes("integration guide"));
});

test("the open questions of the AI draft are the ones the rules find in the sent turns, never the model's", () => {
  const draft = aiDraft();
  assert.deepEqual(draft.questions, ['Asked by Maren Solvik: "How long does her approval take?"', 'Asked by Kwame Lindqvist: "What happens to our data if we cancel?"']);
  // With the turn that asks it left out, the question is gone.
  const without = aiDraft(undefined, parsed.turns.filter((turn) => turn.n !== 20));
  assert.deepEqual(without.questions, ['Asked by Maren Solvik: "How long does her approval take?"']);
});

test("turns sent with gaps in their numbers are read without mixing them up", () => {
  const sent = parsed.turns.filter((turn) => turn.n % 2 === 0 || turn.n > 15);
  const draft = aiDraft({ steps: [{ step: "x", owner: "", due: "", quote: "I will introduce you to Rosalind by email tomorrow." }] }, sent);
  assert.equal(draft.steps[0], 'Owner: Odette Farnsby. Due: 2026-12-16. Said on the call: "I will introduce you to Rosalind by email tomorrow."');
});

test("the same line pointed at twice is listed once", () => {
  const quote = "I'll send the integration guide and a sample export by Friday.";
  const draft = aiDraft({ steps: [{ step: "a", owner: "", due: "", quote }, { step: "b", owner: "", due: "", quote: "send the integration guide" }] });
  assert.equal(draft.steps.length, 1);
});

test("the AI draft checks each quote itself, so notes that were tampered with cannot add a line", () => {
  const notes = Notes.fromAi(input, reply(), parsed.turns, Verify, FIELDS);
  const steps = notes.sections.find((part) => part.id === "steps");
  steps.items.push({ text: "Injected", quote: MADE_UP, owner: "X", due: "Y", speaker: "Z", time: "" });
  steps.items.push({ text: "Injected", quote: "", owner: "X" });
  steps.items.push(null);
  const draft = FollowUp.fromAi(notes, parsed.turns, input, Verify, Extract, Dates);
  assert.equal(draft.steps.length, 1);
  assert.ok(!draft.text.includes(MADE_UP));
});

test("with no step found and no question, the AI draft is empty", () => {
  const sent = [{ n: 1, speaker: "Ann Roe", time: "", text: "Hello all." }];
  const draft = aiDraft({ steps: [{ step: "x", owner: "", due: "", quote: MADE_UP }] }, sent);
  assert.equal(draft.empty, true);
  assert.equal(draft.text, "");
});

test("notes, turns and context of the wrong kind give an empty draft and do not throw", () => {
  for (const [notes, sent, context] of [[null, null, null], [{}, [], {}], [{ sections: "x" }, "y", 4], [{ sections: [null, { id: "steps", items: "x" }] }, [null, 4, {}], { callDate: 5, sellers: "x" }]]) {
    assert.equal(FollowUp.fromAi(notes, sent, context, Verify, Extract, Dates).empty, true);
  }
});

test("a long turn is cut to a piece of the turn around the quote", () => {
  const filler = "and then some more words about the plan ".repeat(12);
  const sent = [{ n: 1, speaker: "Ann Roe", time: "", text: "So " + filler + "I'll send the signed copy over " + filler + "soon" }];
  const draft = aiDraft({ steps: [{ step: "x", owner: "", due: "", quote: "I'll send the signed copy over" }] }, sent);
  const line = draft.steps[0].slice(draft.steps[0].indexOf('"') + 1, -1);
  assert.ok(line.length <= 300);
  assert.ok(sent[0].text.includes(line));
  assert.ok(line.includes("I'll send the signed copy over"));
});

// ---- What it says and what it must never do ----

test("the notes say the draft is rule-built, that no model wrote it, and that the page does not send email", () => {
  for (const note of [FollowUp.RULES_NOTE, FollowUp.AI_NOTE]) {
    assert.match(note, /This page does not send email\. Copy the draft, paste it into your own mail program/);
    assert.match(note, /read it before you send it\./);
  }
  assert.match(FollowUp.RULES_NOTE, /Built by fixed rules .* No model wrote any of it\./);
  assert.match(FollowUp.AI_NOTE, /Built by fixed rules, not by the model\./);
  assert.match(FollowUp.AI_NOTE, /Nothing under "Not found in the transcript" is used, and neither is the model's wording, its owners, its due dates, its summary or its list of open questions\./);
});

test("the module builds no address and no link, and has no network, page, clock or storage code", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "followup.js"), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /mailto|https?:|href|encodeURI|\bfetch\b|XMLHttpRequest|sendBeacon|\bdocument\b|\bwindow\b|\bnavigator\b|\blocation\b|Date\.now|new Date|localStorage|RegExp\(/i);
  // Of an item of the AI notes it reads the quote alone, to check it and to find its line.
  assert.doesNotMatch(code, /item\.(text|owner|due|detail|label|where|speaker|time|reason)\b/);
  assert.equal(code.match(/item\.quote/g).length, 2);
});
