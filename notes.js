// Puts the notes together from what the rules found, or from a model's
// reply once every quote in it has been checked. Pure data in, pure data
// out: no DOM and no network. This file is never given an API key.
//
// The notes always have the same seven sections, in the same order. A
// section the rules cannot fill says so. It is never filled with a guess.
(function (root) {
  "use strict";

  var SECTIONS = [
    { id: "summary", title: "Call summary" },
    { id: "steps", title: "Next steps" },
    { id: "objections", title: "Objections and concerns raised by the buyer" },
    { id: "people", title: "People mentioned and roles" },
    { id: "numbers", title: "Numbers that matter" },
    { id: "fields", title: "Suggested CRM field updates" },
    { id: "questions", title: "Open questions not answered on the call" },
  ];

  var NEEDS = "Needs a model or a person. The rules only find words. They do not judge what was meant, so this section is left for you.";
  var RULES_NOTE =
    "Rules-only notes. Every line is a piece of the transcript that matched a fixed rule. Nothing was sent anywhere, and nothing here is a judgement.";
  var AI_NOTE =
    "AI notes. A model wrote this from the turns you sent. Each quote was checked against those turns in your browser. Treat the rest as a draft to check.";
  var UNVERIFIED_TITLE = "Not found in the transcript";
  var UNVERIFIED_NOTE =
    "The model gave these with a quote or a name that does not appear in the turns you sent. They may be made up. Do not rely on them, and they are left out of the CSV.";

  function section(id) {
    for (var i = 0; i < SECTIONS.length; i++)
      if (SECTIONS[i].id === id) return { id: id, title: SECTIONS[i].title, note: "", needs: false, items: [], facts: [], table: null };
    return null;
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many);
  }

  function withCommas(count) {
    return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // "Dana Whitlock, 00:12:34", or "Dana Whitlock, turn 7" when there is no timestamp.
  function where(place) {
    var name = place.speaker !== "" ? place.speaker : "Unknown speaker";
    return name + ", " + (place.time !== "" ? place.time : "turn " + (place.turn !== undefined ? place.turn : place.n));
  }

  function item(fields) {
    var base = { label: "", text: "", detail: "", quote: "", where: "", reason: "", owner: "", due: "", speaker: "", time: "" };
    Object.keys(fields).forEach(function (name) {
      base[name] = fields[name];
    });
    return base;
  }

  function header(input, mode) {
    return {
      mode: mode,
      title: String((input && input.title) || ""),
      callDate: String((input && input.callDate) || ""),
      sellers: input && Array.isArray(input.sellers) ? input.sellers.slice() : [],
      note: mode === "ai" ? AI_NOTE : RULES_NOTE,
      meta: "",
      empty: true,
      sections: [],
      unverified: null,
      checked: null,
    };
  }

  function sideWords(side) {
    return side === "seller" ? "seller's side" : side === "buyer" ? "buyer's side" : "";
  }

  // The rules-only notes. `parsed` is what transcript.js returned and
  // `extraction` is what extract.js returned for it.
  function fromRules(input, parsed, extraction) {
    var notes = header(input, "rules");
    notes.empty = parsed.turns.length === 0;
    notes.meta =
      "Read as " +
      parsed.formatLabel +
      ": " +
      plural(parsed.turns.length, "turn", "turns") +
      ", " +
      (parsed.speakers.length === 0 ? "no speaker names" : plural(parsed.speakers.length, "speaker", "speakers")) +
      ", " +
      withCommas(parsed.chars) +
      " characters.";

    var summary = section("summary");
    summary.needs = true;
    summary.note = NEEDS;

    var steps = section("steps");
    steps.note = "Lines that hold one of your commitment words, quoted as said. The owner is whoever said the line. A word can be used in another sense, so read each one.";
    if (extraction.counts.steps > extraction.steps.length) steps.note += " Showing " + extraction.steps.length + " of " + plural(extraction.counts.steps, "match", "matches") + ".";
    extraction.steps.forEach(function (step) {
      var due =
        step.dueText === ""
          ? "Due: not stated in this line."
          : step.due !== ""
            ? "Due: " + step.due + ', said as "' + step.dueText + '".'
            : 'Due: said as "' + step.dueText + '". ' + (extraction.callDateSet ? "The rules could not work out the day." : "Set the call date to work out the day.");
      var owner = step.owner !== "" ? step.owner : "Unknown speaker";
      steps.items.push(
        item({
          detail: "Owner: " + owner + (step.side !== "" ? " (" + sideWords(step.side) + ")" : "") + ". " + due,
          quote: step.quote,
          where: where(step),
          owner: owner,
          due: step.due !== "" ? step.due : step.dueText,
          speaker: owner,
          time: step.time,
        })
      );
    });

    var objections = section("objections");
    objections.note = extraction.sidesKnown
      ? "Lines that hold one of your objection words, from speakers you did not mark as on the seller's side. A word can be used in another sense, so read each one."
      : "Lines that hold one of your objection words. No speaker is marked as on the seller's side, so lines from every speaker are checked.";
    if (extraction.counts.objections > extraction.objections.length)
      objections.note += " Showing " + extraction.objections.length + " of " + plural(extraction.counts.objections, "match", "matches") + ".";
    extraction.objections.forEach(function (found) {
      objections.items.push(item({ label: found.word, quote: found.quote, where: where(found), speaker: found.speaker, time: found.time }));
    });

    var people = section("people");
    people.note = "Speakers on the call, and names said next to a job title. A person mentioned with no title beside the name is not listed. Who decides and who pays needs a model or a person.";
    var titled = {};
    extraction.people.forEach(function (person) {
      titled["p:" + person.name.toLowerCase()] = person;
    });
    var listed = {};
    parsed.speakers.slice(0, 12).forEach(function (speaker) {
      var id = "p:" + speaker.name.toLowerCase();
      listed[id] = true;
      var side = "";
      if (extraction.sidesKnown) side = notes.sellers.some(function (name) { return String(name).toLowerCase() === speaker.name.toLowerCase(); }) ? "seller" : "buyer";
      var person = titled[id];
      people.items.push(
        item({
          text: speaker.name + (person ? ", " + person.title : "") + ", speaker on the call" + (side !== "" ? ", " + sideWords(side) : ""),
          quote: person ? person.quote : "",
          where: person ? where(person) : "",
        })
      );
    });
    extraction.people.forEach(function (person) {
      if (listed["p:" + person.name.toLowerCase()]) return;
      people.items.push(item({ text: person.name + ", " + person.title, quote: person.quote, where: where(person) }));
    });

    var numbers = section("numbers");
    numbers.note = "Amounts of money, percentages, counts with a unit, dates and the names you asked to look for, found by pattern. Which of them matter needs a model or a person.";
    ["Money", "Percent", "Count"].forEach(function (kind) {
      var values = extraction.numbers
        .filter(function (number) {
          return number.kind === kind;
        })
        .map(function (number) {
          return { text: number.text, source: where(number) };
        });
      if (values.length > 0) numbers.facts.push({ label: kind === "Money" ? "Money" : kind === "Percent" ? "Percentages" : "Counts", values: values });
    });
    if (extraction.dates.length > 0)
      numbers.facts.push({
        label: "Dates",
        values: extraction.dates.map(function (date) {
          return { text: date.label !== "" && date.label !== date.text ? date.text + " = " + date.label : date.text, source: where(date) };
        }),
      });
    extraction.mentions.forEach(function (mention) {
      numbers.items.push(
        item({ label: "Name you asked for", text: mention.word + ", in " + plural(mention.count, "line", "lines"), quote: mention.quote, where: where(mention) })
      );
    });
    if (
      !extraction.callDateSet &&
      extraction.dates.some(function (date) {
        return date.label === "";
      })
    )
      numbers.note += " No call date is set, so a date such as \"by Friday\" is shown as said and not worked out.";

    var fields = section("fields");
    fields.note =
      "Three fields have a rule. Next step is the commitment line with the earliest date the rules could work out, or the last commitment line when none has a date. " +
      "Next step date is that line's date. Budget stated is the first amount of money in a line that holds the word budget. Every other field needs a model or a person.";
    if (
      extraction.fields.some(function (row) {
        return row.own === true;
      })
    )
      fields.note += " A field you gave words of its own is filled with the first line that holds one of them, from any speaker, quoted as said. When none of its words are found it needs a model or a person.";
    fields.table = extraction.fields.map(function (row) {
      return {
        field: row.field,
        value: row.value,
        quote: row.quote,
        where: row.needs ? "" : where(row) + (row.own === true && row.lines > 1 ? ", the first of " + row.lines + " lines that hold one of its words" : ""),
        speaker: row.needs ? "" : row.speaker !== "" ? row.speaker : "Unknown speaker",
        time: row.time,
        needs: row.needs,
        note: row.note,
      };
    });

    var questions = section("questions");
    if (!extraction.named) questions.note = "The transcript has no speaker names, so the rules cannot tell who replied to whom. This section needs a model or a person.";
    else
      questions.note =
        "A simple check, not a reading of the call. A question is listed when no one else replied within the next four turns, when the reply was only another question, " +
        'or when the reply holds a put-off phrase such as "get back to you" or "not sure". It misses a question that was dodged in other words, and it can list one that was answered later.';
    if (extraction.counts.questions > extraction.questions.length)
      questions.note += " Showing " + extraction.questions.length + " of " + plural(extraction.counts.questions, "match", "matches") + ".";
    extraction.questions.forEach(function (question) {
      questions.items.push(item({ text: question.reason, quote: question.quote, where: where(question) }));
    });

    notes.sections = [summary, steps, objections, people, numbers, fields, questions];
    return notes;
  }

  // The AI notes. `result` is a reply that ai.js has already checked for
  // shape and cut to length. `sent` is the list of turns that was sent,
  // each { n, speaker, time, text }. `verify` is verify.js. `fields` is the
  // list of CRM field names that was sent.
  // Every next step, objection, number, person and field update is checked
  // here: one whose quote is not a piece of a sent turn is moved out of its
  // section and into `unverified`.
  function fromAi(input, result, sent, verify, fields) {
    var prepared = verify.prepare(sent);
    var notes = header(input, "ai");
    notes.empty = false;
    notes.meta = "Written from the " + plural(sent.length, "turn", "turns") + " you sent.";
    var unverified = { title: UNVERIFIED_TITLE, note: UNVERIFIED_NOTE, items: [] };

    function found(checked) {
      var turn = prepared[checked.turn];
      return { speaker: turn.speaker !== "" ? turn.speaker : "Unknown speaker", time: turn.time, where: where({ speaker: turn.speaker, time: turn.time, turn: turn.n }) };
    }

    var summary = section("summary");
    summary.note = "The model's summary of the turns you sent. It is not checked word for word.";
    if (result.summary !== "") summary.items.push(item({ text: result.summary }));

    var steps = section("steps");
    steps.note = "Each quote below was found in the transcript, said by the speaker named beside it. The owner and the due date are the model's reading.";
    result.steps.forEach(function (step) {
      var detail = "Owner: " + (step.owner !== "" ? step.owner : "not stated") + ". Due: " + (step.due !== "" ? step.due : "not stated") + ".";
      var checked = verify.check(step.quote, prepared);
      if (checked.found) {
        var at = found(checked);
        steps.items.push(item({ text: step.step, detail: detail, quote: step.quote, where: at.where, owner: step.owner, due: step.due, speaker: at.speaker, time: at.time }));
      } else unverified.items.push(item({ label: "Next step", text: step.step, detail: detail, quote: step.quote, reason: checked.reason }));
    });

    var objections = section("objections");
    objections.note = "Each quote below was found in the transcript, said by the speaker named beside it. Whether it is an objection is the model's reading.";
    result.objections.forEach(function (objection) {
      var checked = verify.check(objection.quote, prepared);
      if (checked.found) {
        var at = found(checked);
        objections.items.push(item({ text: objection.objection, quote: objection.quote, where: at.where, speaker: at.speaker, time: at.time }));
      } else unverified.items.push(item({ label: "Objection", text: objection.objection, quote: objection.quote, reason: checked.reason }));
    });

    var people = section("people");
    people.note = "Each name below appears in the transcript. The role is the model's reading and is not checked.";
    result.people.forEach(function (person) {
      var text = person.role === "" ? person.name : person.name + ", " + person.role;
      if (verify.mentions(person.name, prepared)) people.items.push(item({ text: text }));
      else unverified.items.push(item({ label: "Person", text: text, reason: "This name does not appear in the transcript." }));
    });

    var numbers = section("numbers");
    numbers.note = "Each quote below was found in the transcript. That the value matches the quote is not checked, so read both.";
    result.numbers.forEach(function (number) {
      var checked = verify.check(number.quote, prepared);
      if (checked.found) {
        var at = found(checked);
        numbers.items.push(item({ label: number.label, text: number.value, quote: number.quote, where: at.where, speaker: at.speaker, time: at.time }));
      } else unverified.items.push(item({ label: "Number", text: (number.label !== "" ? number.label + ": " : "") + number.value, quote: number.quote, reason: checked.reason }));
    });

    var table = section("fields");
    table.note = "A suggestion for each field you listed, with the line it rests on. Each quote was found in the transcript. The value is the model's reading, so check it before it goes into your CRM.";
    var names = Array.isArray(fields) ? fields : [];
    var rows = names.map(function (name) {
      return { field: name, value: "", quote: "", where: "", speaker: "", time: "", needs: true, note: "The model suggested nothing for this field." };
    });
    result.fields.forEach(function (update) {
      var row = null;
      for (var i = 0; i < rows.length; i++) if (rows[i].field.toLowerCase() === update.field.toLowerCase()) row = rows[i];
      // A field that was not asked for is dropped.
      if (row === null) return;
      var checked = verify.check(update.quote, prepared);
      if (!checked.found) {
        unverified.items.push(item({ label: "Field update", text: row.field + ": " + update.value, quote: update.quote, reason: checked.reason }));
        return;
      }
      if (!row.needs) return;
      var at = found(checked);
      row.value = update.value;
      row.quote = update.quote;
      row.where = at.where;
      row.speaker = at.speaker;
      row.time = at.time;
      row.needs = false;
      row.note = "";
    });
    table.table = rows;

    var questions = section("questions");
    questions.note = "What the model says was asked or needed and not answered on the call. It only saw the turns you sent, and this list is not checked against them.";
    result.questions.forEach(function (text) {
      questions.items.push(item({ text: text }));
    });

    notes.sections = [summary, steps, objections, people, numbers, table, questions];
    notes.unverified = unverified;
    var passed =
      steps.items.length +
      objections.items.length +
      people.items.length +
      numbers.items.length +
      rows.filter(function (row) {
        return !row.needs;
      }).length;
    notes.checked = { passed: passed, failed: unverified.items.length };
    return notes;
  }

  var api = {
    SECTIONS: SECTIONS,
    NEEDS: NEEDS,
    RULES_NOTE: RULES_NOTE,
    AI_NOTE: AI_NOTE,
    UNVERIFIED_TITLE: UNVERIFIED_TITLE,
    UNVERIFIED_NOTE: UNVERIFIED_NOTE,
    where: where,
    fromRules: fromRules,
    fromAi: fromAi,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesNotes = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
