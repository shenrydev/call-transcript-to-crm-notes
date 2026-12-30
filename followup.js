// Builds a plain-text draft of a follow-up email from the next steps and
// the open questions. Pure data in, pure text out: no DOM and no network.
//
// Every sentence of the draft is either fixed text written in this file or
// a line copied from the transcript. No model writes any of it. In AI mode
// a model only points at lines: a next step is used only when its quote is
// found in a turn that was sent, and what goes into the draft is that line
// of the transcript, the speaker of that turn and a date worked out by the
// date rules. The model's own wording, owner, due date and questions are
// never read here, and neither is anything it gave with a quote that was
// not found.
//
// The draft is text to copy. Nothing here sends it, and nothing here
// builds a link or an address from it.
(function (root) {
  "use strict";

  var TITLE = "Follow-up email draft";
  var UNKNOWN = "Unknown speaker";

  var LIMITS = { steps: 40, questions: 20, line: 300, name: 60, due: 60 };

  var TEXT = {
    subject: "Follow-up from our call",
    greeting: "Hello [Name],",
    intro: "Thank you for your time on our call",
    introEnd: "Below are the next steps and the open questions, quoted as they were said on the call.",
    steps: "Next steps:",
    noSteps: "No next step was found in the transcript.",
    questions: "Open questions:",
    closing: "Please reply if anything here is wrong or missing.",
    signOff: "Best regards,",
    name: "[Your name]",
  };

  var SEND_NOTE = "This page does not send email. Copy the draft, paste it into your own mail program, fill in the two placeholders in square brackets and read it before you send it.";
  var RULES_NOTE =
    "Built by fixed rules from the next steps and the open questions in these notes, each quoted as said. No model wrote any of it. " +
    "The owner of a step is whoever said the line, and a line can hold a commitment word used in another sense, so check each one. " +
    SEND_NOTE;
  var AI_NOTE =
    "Built by fixed rules, not by the model. A next step is used only when its quote was found in the turns you sent, and what is written here is that line of the transcript, " +
    "with the speaker of the line as the owner and a due date worked out by the date rules. " +
    'Nothing under "Not found in the transcript" is used, and neither is the model\'s wording, its owners, its due dates, its summary or its list of open questions. ' +
    "The open questions are the ones the rules found in the turns you sent. " +
    SEND_NOTE;
  var EMPTY_NOTE = "There is nothing to draft from: no next step and no open question was found.";

  // One line of plain text, cut at a limit on a whole character.
  function flat(value, limit) {
    var text = String(value === null || value === undefined ? "" : value)
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length <= limit) return text;
    var kept = text.slice(0, limit);
    var last = kept.charCodeAt(kept.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) kept = kept.slice(0, -1);
    return kept.trim() + "...";
  }

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  // The draft, from lines that are already known to be in the transcript.
  // `input` is { callDate, steps, questions }:
  //   steps      a list of { text, owner, due, dueText }
  //   questions  a list of { text, speaker }
  // `text` is a line of the transcript, `due` a day the date rules worked
  // out and `dueText` the date as it was said.
  // Returns { title, note, empty, subject, greeting, intro, stepsTitle,
  // steps, questionsTitle, questions, closing, signOff, name, text }, where
  // `steps` and `questions` are lists of finished lines and `text` is the
  // whole draft with line breaks.
  function build(input, note) {
    var source = input !== null && typeof input === "object" ? input : {};
    var date = /^\d{4}-\d{2}-\d{2}$/.test(String(source.callDate)) ? String(source.callDate) : "";
    var seen = {};
    var steps = [];
    list(source.steps).forEach(function (step) {
      if (step === null || typeof step !== "object" || steps.length >= LIMITS.steps) return;
      var text = flat(step.text, LIMITS.line);
      if (text === "" || seen["s:" + text] !== undefined) return;
      seen["s:" + text] = true;
      var owner = flat(step.owner, LIMITS.name);
      var due = flat(step.due, LIMITS.due);
      var said = flat(step.dueText, LIMITS.due);
      steps.push(
        "Owner: " + (owner !== "" ? owner : UNKNOWN) + ". Due: " + (due !== "" ? due : said !== "" ? 'said as "' + said + '"' : "not stated") + '. Said on the call: "' + text + '"'
      );
    });
    var questions = [];
    list(source.questions).forEach(function (question) {
      if (question === null || typeof question !== "object" || questions.length >= LIMITS.questions) return;
      var text = flat(question.text, LIMITS.line);
      if (text === "" || seen["q:" + text] !== undefined) return;
      seen["q:" + text] = true;
      var speaker = flat(question.speaker, LIMITS.name);
      questions.push("Asked by " + (speaker !== "" ? speaker : UNKNOWN) + ': "' + text + '"');
    });

    var draft = {
      title: TITLE,
      note: typeof note === "string" ? note : RULES_NOTE,
      empty: steps.length === 0 && questions.length === 0,
      subject: TEXT.subject + (date !== "" ? " on " + date : ""),
      greeting: TEXT.greeting,
      intro: TEXT.intro + (date !== "" ? " on " + date : "") + ". " + TEXT.introEnd,
      stepsTitle: TEXT.steps,
      steps: steps,
      noSteps: TEXT.noSteps,
      questionsTitle: TEXT.questions,
      questions: questions,
      closing: TEXT.closing,
      signOff: TEXT.signOff,
      name: TEXT.name,
      text: "",
    };
    if (draft.empty) {
      draft.note = EMPTY_NOTE;
      return draft;
    }
    var lines = ["Subject: " + draft.subject, "", draft.greeting, "", draft.intro, "", draft.stepsTitle];
    if (steps.length === 0) lines.push(draft.noSteps);
    steps.forEach(function (line, index) {
      lines.push(index + 1 + ". " + line);
    });
    if (questions.length > 0) {
      lines.push("", draft.questionsTitle);
      questions.forEach(function (line, index) {
        lines.push(index + 1 + ". " + line);
      });
    }
    lines.push("", draft.closing, "", draft.signOff, draft.name);
    draft.text = lines.join("\n") + "\n";
    return draft;
  }

  // The draft for the rules-only notes. `extraction` is what extract.js
  // returned: every step and question in it is a line of the transcript.
  function fromRules(extraction, callDate) {
    var found = extraction !== null && typeof extraction === "object" ? extraction : {};
    return build(
      {
        callDate: callDate,
        steps: list(found.steps).map(function (step) {
          return { text: step.quote, owner: step.owner, due: step.due, dueText: step.dueText };
        }),
        questions: list(found.questions).map(function (question) {
          return { text: question.quote, speaker: question.speaker };
        }),
      },
      RULES_NOTE
    );
  }

  // The sentences of one turn that hold a quote, copied from the turn. If
  // they cannot be singled out, the turn itself is used. Either way the
  // words come from the transcript and not from the model.
  function lineOf(turnText, quote, verify, Extract) {
    var wanted = verify.core(quote);
    var sentences = Extract.splitSentences(turnText);
    for (var size = 1; size <= sentences.length && size <= 6; size++) {
      for (var from = 0; from + size <= sentences.length; from++) {
        var piece = sentences.slice(from, from + size).join(" ");
        var at = verify.wholeIndex(verify.normalize(piece), wanted);
        // A long line is cut to a span around the place of the quote.
        if (at !== -1) return piece.length > LIMITS.line ? Extract.quoteAround(piece, at) : piece;
      }
    }
    var place = verify.wholeIndex(verify.normalize(turnText), wanted);
    return turnText.length > LIMITS.line ? Extract.quoteAround(turnText, Math.max(0, place)) : turnText;
  }

  // The draft for the AI notes.
  //   notes     what notes.js built from a model's reply
  //   sent      the turns that were sent, each { n, speaker, time, text }
  //   context   { callDate, sellers } as they were when the turns were sent
  //   verify, Extract, Dates   verify.js, extract.js and dates.js
  // Each next step is checked against the sent turns again here, so a step
  // can only get in if its quote is in one of them.
  function fromAi(notes, sent, context, verify, Extract, Dates) {
    var turns = list(sent).map(function (turn, index) {
      return { n: index + 1, speaker: String(turn && turn.speaker !== undefined ? turn.speaker : ""), time: String(turn && turn.time !== undefined ? turn.time : ""), text: String(turn && turn.text !== undefined ? turn.text : "") };
    });
    var prepared = verify.prepare(turns);
    var about = context !== null && typeof context === "object" ? context : {};
    var callDate = typeof about.callDate === "string" ? about.callDate : "";
    var call = Dates.parseIso(callDate);
    var steps = [];
    list(notes && notes.sections).forEach(function (part) {
      if (!part || part.id !== "steps") return;
      list(part.items).forEach(function (item) {
        var checked = verify.check(item && item.quote, prepared);
        if (!checked.found) return;
        var turn = turns[checked.turn];
        var line = lineOf(turn.text, item.quote, verify, Extract);
        var dates = Dates.findResolved(line.replace(/[\u2018\u2019\u201b\u2032]/g, "'"), call);
        var due = dates.filter(function (date) {
          return date.label !== "";
        })[0];
        steps.push({ text: line, owner: turn.speaker, due: due ? due.label : "", dueText: dates.length > 0 ? (due || dates[0]).text : "" });
      });
    });
    // The open questions come from the rules, run over the turns that were sent.
    var extraction = Extract.extract({ turns: turns }, { callDate: callDate, sellers: list(about.sellers), fields: [] }, Dates);
    return build(
      {
        callDate: callDate,
        steps: steps,
        questions: extraction.questions.map(function (question) {
          return { text: question.quote, speaker: question.speaker };
        }),
      },
      AI_NOTE
    );
  }

  var api = {
    TITLE: TITLE,
    LIMITS: LIMITS,
    TEXT: TEXT,
    RULES_NOTE: RULES_NOTE,
    AI_NOTE: AI_NOTE,
    EMPTY_NOTE: EMPTY_NOTE,
    SEND_NOTE: SEND_NOTE,
    build: build,
    fromRules: fromRules,
    fromAi: fromAi,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesFollowUp = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
