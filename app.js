// Connects the page to the rules. Reads the pasted transcript, builds the
// rules-only notes as you type and writes them to the page as plain text.
// Nothing here stores anything, and nothing here makes a request: the one
// place that can is net.js, and only after Send is pressed in the AI section.
// This page never reads its own address, so nothing can be loaded from a link.
// A file is read only when it is picked in one of two file fields, and its
// text goes straight to the one module that checks it.
(function () {
  "use strict";

  var Transcript = window.CallNotesTranscript;
  var Dates = window.CallNotesDates;
  var Extract = window.CallNotesExtract;
  var Sample = window.CallNotesSample;
  var Verify = window.CallNotesVerify;
  var Notes = window.CallNotesNotes;
  var Report = window.CallNotesReport;
  var Csv = window.CallNotesCsv;
  var Talk = window.CallNotesTalk;
  var FollowUp = window.CallNotesFollowUp;
  var Timeline = window.CallNotesTimeline;
  var Template = window.CallNotesTemplate;
  var Mask = window.CallNotesMask;
  var Ai = window.CallNotesAi;
  var Net = window.CallNotesNet;

  var MD_NAME = Report.FILE_NAME;
  var CSV_NAME = Csv.FILE_NAME;
  var SAVED_NAME = Timeline.FILE_NAME;
  var TEMPLATE_NAME = Template.FILE_NAME;
  var TITLE_CHARS = 80;

  // Everything the page knows. All of it is gone on reload.
  // `parsed` is the transcript box read into turns.
  var parsed = Transcript.parse("");
  // The names of the speakers ticked as on the seller's side.
  var sellers = [];
  var words = Extract.defaultWords();
  var crmFields = Extract.defaultFields();
  // The words of each field's own rule, one list for each field. They
  // stay in the page: only the field names are ever sent.
  var fieldRules = [];
  // The saved notes that make up the deal timeline, as checked copies.
  var timelineRecords = [];
  // The extra things to mask, or null while the typed list is not accepted.
  var maskTerms = [];
  // The numbers of the turns left out of an AI request.
  var excluded = [];
  var turnsShown = false;

  // The AI mode. `aiNotes` is the last set of notes a model wrote, already checked.
  var aiNotes = null;
  var aiStale = false;
  var view = "rules";
  var previewPlan = null;
  var active = null;
  var runToken = 0;

  // The API key. It lives in this one variable and in its own input, and
  // nowhere else. It is handed to Ai.buildRequest and to nothing else.
  var apiKey = "";

  function byId(id) {
    return document.getElementById(id);
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function empty(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many);
  }

  function withCommas(count) {
    return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function setStatus(id, text) {
    var status = byId(id);
    status.textContent = text;
    setTimeout(function () {
      if (status.textContent === text) status.textContent = "";
    }, 5000);
  }

  function showError(id, text) {
    var node = byId(id);
    node.textContent = text;
    node.hidden = false;
  }

  function hideError(id) {
    var node = byId(id);
    node.textContent = "";
    node.hidden = true;
  }

  // Fills a select with [value, words] pairs and picks one.
  function fillSelect(select, options, current) {
    empty(select);
    options.forEach(function (pair) {
      var option = make("option", "", pair[1]);
      option.value = pair[0];
      if (pair[0] === current) option.selected = true;
      select.appendChild(option);
    });
    select.value = current;
  }

  // A tick box with its label, in the same shape the page uses everywhere.
  function tickBox(id, text, checked, onChange) {
    var label = make("label", "check");
    label.setAttribute("for", id);
    var box = make("input");
    box.type = "checkbox";
    box.id = id;
    box.checked = checked;
    box.addEventListener("change", function () {
      onChange(box.checked);
    });
    label.appendChild(box);
    label.appendChild(make("span", "", text));
    return label;
  }

  // ---- What was typed ---------------------------------------------------

  function sameName(a, b) {
    return String(a).toLowerCase() === String(b).toLowerCase();
  }

  function isSeller(name) {
    return sellers.some(function (seller) {
      return sameName(seller, name);
    });
  }

  // The call name, the call date and the seller's side, cleaned the same way for every use.
  function typed() {
    var date = byId("call-date").value;
    return {
      title: Transcript.tidy(byId("call-title").value).slice(0, TITLE_CHARS),
      callDate: Dates.parseIso(date) === null ? "" : date,
      sellers: parsed.speakers
        .map(function (speaker) {
          return speaker.name;
        })
        .filter(isSeller),
    };
  }

  // ---- The transcript box -----------------------------------------------

  function countText(length) {
    var cap = Transcript.LIMITS.chars;
    if (length > cap) return withCommas(length) + " characters. Only the first " + withCommas(cap) + " are read.";
    return withCommas(length) + " of " + withCommas(cap) + " characters.";
  }

  function renderRead() {
    var length = byId("transcript").value.length;
    var count = byId("transcript-count");
    count.textContent = countText(length);
    count.className = length > Transcript.LIMITS.chars ? "help warn" : "help";
    byId("transcript-read").textContent =
      parsed.turns.length === 0
        ? ""
        : "Read as " +
          parsed.formatLabel +
          ": " +
          plural(parsed.turns.length, "turn", "turns") +
          ", " +
          (parsed.speakers.length === 0 ? "no speaker names" : plural(parsed.speakers.length, "speaker", "speakers")) +
          "." +
          (parsed.tooManyTurns ? " Only the first " + withCommas(Transcript.LIMITS.turns) + " turns are read." : "");
  }

  function renderSellers() {
    var holder = byId("sellers");
    empty(holder);
    var shown = parsed.speakers.slice(0, Transcript.LIMITS.speakers);
    shown.forEach(function (speaker, index) {
      holder.appendChild(
        tickBox("seller-" + (index + 1), speaker.name + " (" + plural(speaker.turns, "turn", "turns") + ")", isSeller(speaker.name), function (on) {
          sellers = sellers.filter(function (name) {
            return !sameName(name, speaker.name);
          });
          if (on) sellers.push(speaker.name);
          settingsChanged();
        })
      );
    });
    if (shown.length === 0) holder.appendChild(make("p", "help", "No speaker names were found yet. Paste a transcript with a name at the start of each line."));
  }

  function transcriptChanged() {
    parsed = Transcript.parse(byId("transcript").value);
    // The turn numbers have moved, so what was left out no longer applies.
    excluded = [];
    hideTurns();
    renderRead();
    renderSellers();
    settingsChanged();
  }

  function settingsChanged() {
    if (aiNotes !== null) aiStale = true;
    invalidatePreview();
    updatePlanNote();
    renderNotes();
  }

  // ---- The notes --------------------------------------------------------

  // What the rules find in the transcript as it stands.
  function rulesFound(now) {
    return Extract.extract(parsed, { callDate: now.callDate, sellers: now.sellers, words: words, fields: crmFields, fieldWords: fieldRules }, Dates);
  }

  function rulesNotes() {
    var now = typed();
    var extraction = rulesFound(now);
    var notes = Notes.fromRules(now, parsed, extraction);
    // Two additions made by fixed rules: who talked how much, and a draft
    // of a follow-up email built from the lines the rules found.
    notes.talk = Talk.measure(parsed.turns);
    notes.followUp = FollowUp.fromRules(extraction, now.callDate);
    return notes;
  }

  function shownNotes() {
    return view === "ai" && aiNotes !== null ? aiNotes : rulesNotes();
  }

  function itemNode(item) {
    var node = make("li", "item");
    if (item.label || item.text) {
      var head = make("p", "item-head");
      if (item.label) head.appendChild(make("span", "tag", item.label));
      if (item.text) head.appendChild(make("span", "item-text", item.text));
      node.appendChild(head);
    }
    if (item.quote) {
      var quote = make("p", "quote");
      quote.appendChild(make("span", "quote-text", '"' + item.quote + '"'));
      if (item.where) quote.appendChild(make("span", "quote-source", item.where));
      node.appendChild(quote);
    }
    if (item.detail) node.appendChild(make("p", "detail", item.detail));
    if (item.reason) node.appendChild(make("p", "flag", item.reason));
    return node;
  }

  function listNode(items) {
    var list = make("ul", "items");
    items.forEach(function (item) {
      list.appendChild(itemNode(item));
    });
    return list;
  }

  // The field updates as a simple table: field, suggested value, supporting quote.
  function tableNode(rows) {
    var table = make("table", "fields");
    var head = make("thead");
    var top = make("tr");
    ["Field", "Suggested value", "Supporting quote"].forEach(function (text) {
      var cell = make("th", "", text);
      cell.scope = "col";
      top.appendChild(cell);
    });
    head.appendChild(top);
    table.appendChild(head);
    var body = make("tbody");
    rows.forEach(function (row) {
      var line = make("tr", "field-row");
      var name = make("th", "", row.field);
      name.scope = "row";
      line.appendChild(name);
      if (row.needs) {
        line.appendChild(make("td", "none", row.note));
        line.appendChild(make("td", "none", ""));
      } else {
        line.appendChild(make("td", "", row.value));
        var cell = make("td");
        cell.appendChild(make("span", "quote-text", '"' + row.quote + '"'));
        cell.appendChild(make("span", "quote-source", row.where));
        line.appendChild(cell);
      }
      body.appendChild(line);
    });
    table.appendChild(body);
    return table;
  }

  function sectionNode(part) {
    var box = make("div", "notes-section");
    box.id = "section-" + part.id;
    box.appendChild(make("h3", "", part.title));
    if (part.needs) {
      box.appendChild(make("p", "needs", part.note));
      return box;
    }
    if (part.note !== "") box.appendChild(make("p", "help section-note", part.note));
    if (part.table !== null) {
      box.appendChild(tableNode(part.table));
      return box;
    }
    if (part.items.length === 0 && part.facts.length === 0) box.appendChild(make("p", "body none", "Nothing found."));
    if (part.items.length > 0) box.appendChild(listNode(part.items));
    part.facts.forEach(function (fact) {
      var line = make("p", "facts");
      line.appendChild(make("strong", "", fact.label + ": "));
      line.appendChild(
        make(
          "span",
          "",
          fact.values
            .map(function (value) {
              return value.text + " (" + value.source + ")";
            })
            .join("; ")
        )
      );
      box.appendChild(line);
    });
    return box;
  }

  // Who talked how much: one row for each speaker. Each cell carries its
  // own label, which only shows on a narrow screen where the header row is hidden.
  function talkNode(talk) {
    var box = make("div", "notes-section");
    box.appendChild(make("h3", "", talk.title));
    box.appendChild(make("p", "help section-note", talk.note));
    if (!talk.named || talk.rows.length === 0) return box;
    box.appendChild(make("p", "help section-note", talk.timeNote));
    var columns = ["Speaker", "Turns", "Words", "Share of words"].concat(talk.timed ? ["Share of time"] : [], ["Longest turn"]);
    var table = make("table", "fields talk");
    var head = make("thead");
    var top = make("tr");
    columns.forEach(function (text) {
      var cell = make("th", "", text);
      cell.scope = "col";
      top.appendChild(cell);
    });
    head.appendChild(top);
    table.appendChild(head);
    var body = make("tbody");
    talk.rows.forEach(function (row) {
      var line = make("tr", "talk-row");
      var name = make("th", "", row.speaker);
      name.scope = "row";
      line.appendChild(name);
      var values = [String(row.turns), String(row.words), row.wordShare].concat(talk.timed ? [row.timeShare] : [], [
        plural(row.longestWords, "word", "words") + ", at " + row.longestWhere,
      ]);
      values.forEach(function (text, index) {
        var cell = make("td");
        cell.appendChild(make("span", "cell-label", columns[index + 1] + ": "));
        cell.appendChild(make("span", "", text));
        line.appendChild(cell);
      });
      body.appendChild(line);
    });
    table.appendChild(body);
    box.appendChild(table);
    return box;
  }

  // The follow-up email draft, as plain text in a read-only box.
  function renderFollowUp(draft) {
    byId("followup-note").textContent = draft.note;
    byId("followup-text").value = draft.text;
    byId("followup-field").hidden = draft.empty;
    byId("copy-followup").disabled = draft.empty;
  }

  function renderNotes() {
    var hasAi = aiNotes !== null;
    byId("view-field").hidden = !hasAi;
    if (hasAi) {
      byId("notes-view").value = view;
      byId("view-note").textContent = aiStale
        ? "You have edited the page since these AI notes were made. They were written from, and checked against, the transcript as it was when you pressed Send."
        : "The AI notes were written from, and checked against, the turns you sent.";
    }
    var notes = shownNotes();
    byId("results-empty").hidden = !notes.empty;
    byId("results-body").hidden = notes.empty;
    var holder = byId("notes-sections");
    var apart = byId("notes-unverified");
    var talk = byId("notes-talk");
    empty(holder);
    empty(apart);
    empty(talk);
    apart.hidden = true;
    renderFollowUp(notes.followUp);
    if (notes.empty) return;
    byId("notes-title").textContent = notes.title === "" ? "Call notes" : notes.title;
    byId("notes-note").textContent = notes.note;
    byId("notes-meta").textContent =
      notes.meta +
      " Call date: " +
      (notes.callDate === "" ? "not set" : notes.callDate) +
      ". Seller's side: " +
      (notes.sellers.length === 0 ? "not marked" : notes.sellers.join(", ")) +
      ".";
    var cut = [];
    if (notes.mode === "rules" && parsed.cut) cut.push("The transcript is over " + withCommas(Transcript.LIMITS.chars) + " characters. Only the first " + withCommas(Transcript.LIMITS.chars) + " were read.");
    if (notes.mode === "rules" && parsed.tooManyTurns) cut.push("The transcript has more than " + withCommas(Transcript.LIMITS.turns) + " turns. Only the first " + withCommas(Transcript.LIMITS.turns) + " were read.");
    byId("notes-cut").hidden = cut.length === 0;
    byId("notes-cut").textContent = cut.join(" ");

    if (notes.unverified && notes.unverified.items.length > 0) {
      apart.appendChild(make("h3", "", notes.unverified.title));
      apart.appendChild(make("p", "help", notes.unverified.note));
      apart.appendChild(listNode(notes.unverified.items));
      apart.hidden = false;
    }
    notes.sections.forEach(function (part) {
      holder.appendChild(sectionNode(part));
    });
    if (!notes.talk.empty) talk.appendChild(talkNode(notes.talk));
  }

  // ---- Copy, download, print --------------------------------------------

  // Shows text in a read-only box to copy by hand, for when the clipboard is not available.
  function showCopyBox(text, label, boxId) {
    if (boxId === "copy-box") byId("copy-box-label").textContent = label;
    var area = byId(boxId === "copy-box" ? "copy-text" : "timeline-copy-text");
    area.value = text;
    byId(boxId).hidden = false;
    area.focus();
    area.select();
  }

  function copyText(text, doneMessage, boxLabel, statusId, boxId) {
    function done() {
      setStatus(statusId, doneMessage);
    }
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.className = "offscreen";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (error) {}
      document.body.removeChild(area);
      if (ok) done();
      else showCopyBox(text, boxLabel, boxId || "copy-box");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  // The download is built in the browser and saved straight to the device,
  // always under one of the four fixed names above.
  function saveFile(text, type, fileName, doneMessage, statusId) {
    try {
      var blob = new Blob([text], { type: type });
      var url = URL.createObjectURL(blob);
      var link = make("a", "offscreen");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      setStatus(statusId, doneMessage);
    } catch (error) {
      setStatus(statusId, "The download did not work in this browser.");
    }
  }

  // ---- The word lists and the field list ----------------------------------

  function showWords() {
    byId("commitment-words").value = Extract.wordsText(words.commitment);
    byId("objection-words").value = Extract.wordsText(words.objection);
    byId("look-for").value = Extract.wordsText(words.lookFor);
    hideError("words-error");
  }

  function showFields() {
    byId("crm-fields").value = Extract.fieldRulesText(crmFields, fieldRules);
    hideError("fields-error");
  }

  function readWords() {
    var commitment = Extract.parseWords(byId("commitment-words").value, false);
    var objection = Extract.parseWords(byId("objection-words").value, false);
    var lookFor = Extract.parseWords(byId("look-for").value, true);
    var bad = !commitment.ok ? commitment : !objection.ok ? objection : !lookFor.ok ? lookFor : null;
    if (bad !== null) {
      showError("words-error", bad.message + " The notes still use the last lists that worked.");
      return;
    }
    hideError("words-error");
    words = { commitment: commitment.words, objection: objection.words, lookFor: lookFor.words };
    renderNotes();
  }

  function readFields() {
    var read = Extract.parseFieldRules(byId("crm-fields").value);
    if (!read.ok) {
      showError("fields-error", read.message + " The notes still use the last list that worked.");
      return;
    }
    hideError("fields-error");
    crmFields = read.fields;
    fieldRules = read.words;
    settingsChanged();
  }

  // ---- Files the page reads -----------------------------------------------

  // Reads the files picked in one file field as text, one after another,
  // and hands back a list with the text of each, or null for one that is
  // too large or could not be read. Nothing but a file's size and its
  // text is looked at. The field is emptied after, so it holds nothing.
  //
  // `most` is how many files may be read. With `each`, every picked file
  // is gone through and `most` counts only the files that `each` says
  // were used: each(text, index) is called for one file at a time with
  // its text, or null for one that is too large or could not be read, or
  // undefined for one that was not read because `most` were used already.
  // It returns true when the file was used. The texts are then not kept.
  function readPicked(input, most, bytes, done, each) {
    var picked = [];
    var list = input.files;
    for (var i = 0; list && i < list.length && (each || i < most); i++) picked.push(list[i]);
    var texts = [];
    var used = 0;
    function take(text) {
      if (!each) texts.push(text);
      else if (each(text, texts.length) === true) {
        used++;
        texts.push(true);
      } else texts.push(false);
      next();
    }
    function next() {
      if (texts.length >= picked.length) {
        input.value = "";
        done(texts);
        return;
      }
      var file = picked[texts.length];
      if (!file || typeof file.size !== "number" || file.size > bytes || typeof file.text !== "function") {
        take(null);
        return;
      }
      if (each && used >= most) {
        take(undefined);
        return;
      }
      file.text().then(
        function (text) {
          take(typeof text === "string" ? text : null);
        },
        function () {
          take(null);
        }
      );
    }
    next();
  }

  // ---- The field template -------------------------------------------------

  function loadTemplate() {
    readPicked(byId("template-file"), 1, Template.LIMITS.chars * 4, function (texts) {
      if (texts.length === 0) return;
      var read = texts[0] === null ? { ok: false, message: Template.MESSAGES.large } : Template.read(texts[0], Extract);
      if (!read.ok) {
        showError("fields-error", read.message + " The notes still use the last list that worked.");
        return;
      }
      crmFields = read.fields;
      fieldRules = read.words;
      showFields();
      settingsChanged();
      setStatus("template-status", "Field template loaded: " + plural(crmFields.length, "field", "fields") + ".");
    });
  }

  // ---- The saved notes and the deal timeline ------------------------------

  // The saved notes of the call on the page. Always what the rules found,
  // whichever notes are shown, so no model-written text goes into the file.
  function saveNotes() {
    hideError("saved-error");
    var now = typed();
    var made = Timeline.record(now, rulesFound(now), parsed.turns);
    if (!made.ok) {
      showError("saved-error", made.message);
      return;
    }
    saveFile(Timeline.serialize(made.record), "application/json;charset=utf-8", SAVED_NAME, "Saved notes downloaded. They hold what the rules found.", "copy-status");
  }

  function timelineItem(quote, where, detail, flag) {
    return itemNode({ label: "", text: "", quote: quote, where: where, detail: detail, reason: flag });
  }

  function timelineGroup(box, title, nodes) {
    box.appendChild(make("h4", "", title));
    if (nodes.length === 0) {
      box.appendChild(make("p", "body none", "Nothing found."));
      return;
    }
    var list = make("ul", "items");
    nodes.forEach(function (node) {
      list.appendChild(node);
    });
    box.appendChild(list);
  }

  function renderTimeline() {
    var timeline = Timeline.build(timelineRecords);
    var holder = byId("timeline-body");
    empty(holder);
    byId("timeline-summary").hidden = timeline.empty;
    byId("timeline-note").hidden = timeline.empty;
    byId("timeline-copy").disabled = timeline.empty;
    byId("timeline-summary").textContent = timeline.empty ? "" : timeline.summary;
    byId("timeline-note").textContent = timeline.empty ? "" : timeline.note;
    byId("timeline-copy-box").hidden = true;
    byId("timeline-copy-text").value = "";
    timeline.calls.forEach(function (call) {
      var box = make("div", "notes-section timeline-call");
      box.appendChild(make("h3", "", call.heading));
      timelineGroup(
        box,
        "Next steps",
        call.steps.map(function (step) {
          var missing = step.state === "missing";
          return timelineItem(step.quote, step.where, step.detail + (missing ? "" : " " + step.status), missing ? step.status : "");
        })
      );
      timelineGroup(
        box,
        "Objections and concerns",
        call.objections.map(function (item) {
          return timelineItem(item.quote, item.where, "", "");
        })
      );
      timelineGroup(
        box,
        "Open questions",
        call.questions.map(function (item) {
          return timelineItem(item.quote, item.where, item.reason, "");
        })
      );
      holder.appendChild(box);
    });
  }

  // Shows the timeline with the records it now holds, and what went wrong, if anything.
  function showTimeline(problems) {
    renderTimeline();
    if (problems.length > 0) showError("timeline-error", problems.join(" "));
    else hideError("timeline-error");
  }

  // Reads the picked saved notes files and adds the calls in them to the
  // timeline. Every picked file is accounted for: used, not used and why,
  // the same as a call already held, or left out because the timeline is
  // full. A file that repeats a call takes no place, and neither does one
  // that is refused, so they never push a different call out. Once the
  // timeline is full the files after that are not read.
  function loadTimelineFiles() {
    var held = timelineRecords.map(function (record) {
      return Timeline.serialize(record);
    });
    var refused = [];
    var repeats = 0;
    var leftOut = 0;
    var added = 0;
    function each(text, index) {
      if (text === undefined) {
        leftOut++;
        return false;
      }
      var read = text === null ? { ok: false, message: Timeline.MESSAGES.large } : Timeline.read(text);
      if (!read.ok) {
        refused.push("File " + (index + 1) + " was not used. " + read.message);
        return false;
      }
      var id = Timeline.serialize(read.record);
      if (held.indexOf(id) !== -1) {
        repeats++;
        return false;
      }
      // The timeline may have been filled by something else while this file was being read.
      if (timelineRecords.length >= Timeline.LIMITS.calls) {
        leftOut++;
        return false;
      }
      held.push(id);
      timelineRecords.push(read.record);
      added++;
      return true;
    }
    readPicked(
      byId("timeline-files"),
      Timeline.LIMITS.calls - timelineRecords.length,
      Timeline.LIMITS.chars * 4,
      function (texts) {
        if (texts.length === 0) return;
        var problems = refused.slice();
        if (leftOut > 0) problems.push("A timeline holds up to " + Timeline.LIMITS.calls + " calls, so " + plural(leftOut, "file was", "files were") + " left out.");
        if (repeats > 0) problems.push(plural(repeats, "file is", "files are") + " the same as one already loaded and " + (repeats === 1 ? "is" : "are") + " used once.");
        showTimeline(problems);
        var parts = [added + " used"];
        if (refused.length > 0) parts.push(refused.length + " not used");
        if (repeats > 0) parts.push(repeats + " the same as another");
        if (leftOut > 0) parts.push(leftOut + " left out");
        setStatus("timeline-status", (added === texts.length ? plural(added, "file", "files") + " read." : plural(texts.length, "file", "files") + " picked: " + parts.join(", ") + ".") + " Nothing was sent anywhere.");
      },
      each
    );
  }

  // The example timeline: the made-up call and two later made-up calls,
  // each read by the rules with the starting lists, as a saved file would be.
  function loadExampleTimeline() {
    var calls = [{ title: Sample.TITLE, callDate: Sample.CALL_DATE, transcript: Sample.TRANSCRIPT }].concat(Sample.LATER_CALLS);
    var records = [];
    calls.forEach(function (call) {
      var read = Transcript.parse(call.transcript);
      var found = Extract.extract(read, { callDate: call.callDate, sellers: Sample.SELLERS, words: Extract.defaultWords(), fields: Extract.defaultFields() }, Dates);
      var made = Timeline.record({ title: call.title, callDate: call.callDate }, found, read.turns);
      if (made.ok) records.push(made.record);
    });
    timelineRecords = records.slice(0, Timeline.LIMITS.calls);
    showTimeline([]);
    setStatus("timeline-status", "Example timeline loaded. The three calls, the people, the companies and every number in them are made up.");
  }

  // ---- Masking before AI mode sends ---------------------------------------

  function readMaskTerms() {
    var read = Mask.parseTerms(byId("mask-terms").value);
    if (read.ok) hideError("mask-error");
    else showError("mask-error", read.message + " Nothing can be previewed with masking on until this list is fixed.");
    maskTerms = read.ok ? read.terms : null;
    invalidatePreview();
  }

  // The numbers of the turns to be sent whose text was cut short by a
  // cap: the last turn of a transcript that was cut at its cap, and a turn
  // that the cap on one request cut.
  function cutTurns(turns) {
    var numbers = [];
    if (parsed.cut && !parsed.tooManyTurns && parsed.turns.length > 0) numbers.push(parsed.turns.length);
    turns.forEach(function (turn) {
      var source = parsed.turns[turn.n - 1];
      if (source && source.text.length > turn.text.length && numbers.indexOf(turn.n) === -1) numbers.push(turn.n);
    });
    return numbers;
  }

  // The same plan with everything it would send masked. The quotes in a
  // reply are checked against these masked turns, since they are what was sent.
  function maskedPlan(plan) {
    if (maskTerms === null) return { ok: false, message: "Fix the list of extra things to mask first, or untick masking." };
    // A turn that a cap cut short may end in half of an address, a number
    // or a listed phrase. Its end is taken off first, so what is masked,
    // previewed and sent holds no such half.
    var whole = Mask.trimTurns(plan.turns, maskTerms, cutTurns(plan.turns));
    if (whole.turns.length === 0) return { ok: false, message: "The transcript was cut at " + withCommas(Transcript.LIMITS.chars) + " characters, and nothing whole is left of the only ticked turn. Tick another turn, or shorten the transcript." };
    plan.turns = whole.turns;
    plan.trimmed = whole.trimmed;
    var made = Mask.apply(plan.turns, plan.input, maskTerms);
    if (!made.ok) return { ok: false, message: made.message };
    plan.turns = made.turns;
    plan.input = made.input;
    plan.fields = made.input.crmFields.slice();
    plan.masked = made;
    return plan;
  }

  // ---- AI mode ----------------------------------------------------------

  function hideTurns() {
    turnsShown = false;
    byId("turn-list").hidden = true;
    empty(byId("turn-list"));
    byId("show-turns").textContent = "Show the turns to choose from";
  }

  // One tick box for each turn. Built only when asked for, since a long call has many.
  function renderTurns() {
    var holder = byId("turn-list");
    empty(holder);
    parsed.turns.forEach(function (turn) {
      var text = turn.text.length > 90 ? turn.text.slice(0, 90) + "..." : turn.text;
      holder.appendChild(
        tickBox("turn-" + turn.n, turn.n + ". " + Transcript.where(turn) + ": " + text, excluded.indexOf(turn.n) === -1, function (on) {
          excluded = excluded.filter(function (n) {
            return n !== turn.n;
          });
          if (!on) excluded.push(turn.n);
          invalidatePreview();
          updatePlanNote();
        })
      );
    });
    holder.hidden = false;
    turnsShown = true;
    byId("show-turns").textContent = "Hide the turns";
  }

  // Leaves out every turn from one number to another, both included.
  function leaveOutRange() {
    hideError("ai-error");
    var from = Number(byId("range-from").value);
    var to = Number(byId("range-to").value);
    var last = parsed.turns.length;
    if (!(Math.floor(from) === from && Math.floor(to) === to && from >= 1 && to >= from && to <= last)) {
      showError("ai-error", last === 0 ? "There are no turns yet." : "Give two whole turn numbers from 1 to " + last + ", the first no larger than the second.");
      return;
    }
    for (var n = from; n <= to; n++) if (excluded.indexOf(n) === -1) excluded.push(n);
    if (turnsShown) renderTurns();
    invalidatePreview();
    updatePlanNote();
  }

  function updatePlanNote() {
    var turns = Ai.turnFields(parsed.turns, excluded);
    var chars = turns.reduce(function (sum, item) {
      return sum + item.text.length;
    }, 0);
    byId("ai-plan").textContent =
      turns.length === 0
        ? "No turn is ticked, so nothing would be sent."
        : turns.length + " of " + plural(parsed.turns.length, "turn", "turns") + " ticked, " + withCommas(chars) + " characters. Nothing is sent until you preview and press Send.";
  }

  // Everything one run would send, worked out before anything is sent.
  function buildPlan() {
    var provider = byId("provider").value;
    if (!Object.prototype.hasOwnProperty.call(Ai.PROVIDERS, provider)) return { ok: false, message: "Pick a provider." };
    var model = Ai.cleanModel(byId("model").value);
    if (model === null) return { ok: false, message: "That model id does not look right. Use letters, digits, dots and dashes." };
    var turns = Ai.turnFields(parsed.turns, excluded);
    if (turns.length === 0) return { ok: false, message: "Leave at least one turn ticked." };
    var now = typed();
    var plan = {
      ok: true,
      provider: provider,
      model: model,
      input: { callDate: now.callDate, sellers: now.sellers, crmFields: crmFields.slice() },
      context: now,
      turns: turns,
      fields: crmFields.slice(),
      // Counted now, from the whole transcript as it stands when the request is planned.
      talk: Talk.measure(parsed.turns),
      jobs: [{}],
      masked: null,
      trimmed: 0,
    };
    return byId("mask-on").checked ? maskedPlan(plan) : plan;
  }

  function invalidatePreview() {
    if (active) return;
    previewPlan = null;
    byId("ai-preview-box").hidden = true;
    byId("ai-preview-body").value = "";
    byId("ai-preview-mask").textContent = "";
  }

  function showPreview() {
    hideError("ai-error");
    var plan = buildPlan();
    if (!plan.ok) {
      invalidatePreview();
      showError("ai-error", plan.message);
      return;
    }
    previewPlan = plan;
    var host = Net.ENDPOINTS[plan.provider].split("/")[2];
    byId("ai-preview-count").textContent = "This will send 1 request to " + host + ". Nothing has been sent yet.";
    byId("ai-preview-what").textContent =
      "It holds " +
      plan.turns.length +
      " of " +
      plural(parsed.turns.length, "turn", "turns") +
      " with their speaker names and timestamps, the call date, the names you marked as on the seller's side and your CRM field names. Your key travels only in a request header to " +
      Ai.PROVIDERS[plan.provider].label +
      " and is not shown anywhere on this page.";
    byId("ai-preview-mask").textContent =
      plan.masked === null
        ? "Masking is off. Email addresses, phone numbers and names in the ticked turns are sent as they are."
        : "Masking is on. In this request " +
          Mask.summary(plan.masked.counts) +
          " were replaced with placeholders. The body below is the masked text, and it is what is sent. " +
          Mask.NAMES_NOTE +
          (plan.trimmed > 0
            ? " The transcript was cut at " +
              withCommas(Transcript.LIMITS.chars) +
              " characters, so the end of the last turn was left out of this request: " +
              plural(plan.trimmed, "character", "characters") +
              ", back to the last whole word that could not be part of an address, a number or a listed phrase."
            : "");
    byId("ai-preview-body").value = Ai.buildBody(plan.provider, plan.model, plan.input, plan.turns);
    byId("ai-preview-box").hidden = false;
  }

  function setRunning(running) {
    byId("ai-send").disabled = running;
    byId("ai-preview").disabled = running;
    byId("ai-stop").disabled = !running;
  }

  function sendPlan() {
    if (active || previewPlan === null) return;
    var plan = previewPlan;
    hideError("ai-error");
    // Checks the key and the request before anything is sent.
    var check = Ai.buildRequest(plan.provider, plan.model, apiKey, plan.input, plan.turns);
    if (!check.ok) {
      showError("ai-error", check.message);
      return;
    }
    var token = ++runToken;
    var message = "";
    var problem = "";
    setRunning(true);
    byId("ai-progress").textContent = "Sending 1 request. Waiting for the reply.";
    active = Net.run({
      provider: plan.provider,
      jobs: plan.jobs,
      build: function () {
        return Ai.buildRequest(plan.provider, plan.model, apiKey, plan.input, plan.turns);
      },
      onResult: function (job, outcome) {
        if (token !== runToken) return;
        if (outcome.kind !== "reply") {
          message = Ai.outcomeMessage(outcome.kind);
          return;
        }
        var reply = Ai.readReply(plan.provider, outcome.status, outcome.text);
        if (!reply.ok) {
          problem = reply.message;
          return;
        }
        // Every quote is checked against the turns that were sent.
        aiNotes = Notes.fromAi(plan.context, reply.result, plan.turns, Verify, plan.fields);
        // Both additions are made by fixed rules. The draft takes only lines
        // of the turns that were sent, and none of the model's own words.
        aiNotes.talk = plan.talk;
        // The seller names are the ones that were sent, so a seller whose
        // name was masked is still known to be one, and the draft is the
        // same with masking on and off.
        aiNotes.followUp = FollowUp.fromAi(aiNotes, plan.turns, { callDate: plan.context.callDate, sellers: plan.input.sellers }, Verify, Extract, Dates);
        // With masking on, everything above was worked out on the masked
        // turns that were sent. Now each placeholder is put back, on this
        // page only, in what came from the reply and from the turns. What
        // was typed on the page, such as the name of the call, was never
        // masked and is left as typed.
        if (plan.masked !== null) {
          var shown = Mask.restore({ sections: aiNotes.sections, unverified: aiNotes.unverified, followUp: aiNotes.followUp }, plan.masked.entries);
          aiNotes.sections = shown.sections;
          aiNotes.unverified = shown.unverified;
          aiNotes.followUp = shown.followUp;
          aiNotes.meta += " Masking was on: " + Mask.summary(plan.masked.counts) + " were sent as placeholders and are shown here as in the transcript.";
        }
        aiStale = false;
        view = "ai";
        var failed = aiNotes.checked.failed;
        message =
          "Finished. The AI notes are shown under \"The notes\". " +
          plural(aiNotes.checked.passed, "item was", "items were") +
          " found in the transcript" +
          (failed > 0 ? ", and " + failed + " " + (failed === 1 ? "was" : "were") + " not found and " + (failed === 1 ? "is" : "are") + " shown apart." : ".");
      },
    });
    active.done.then(function () {
      if (token !== runToken) return;
      active = null;
      setRunning(false);
      invalidatePreview();
      byId("ai-progress").textContent = problem !== "" ? "No AI notes were made." : message;
      if (problem !== "") showError("ai-error", problem);
      renderNotes();
    });
  }

  function resetAi() {
    runToken++;
    if (active) active.stop();
    active = null;
    aiNotes = null;
    aiStale = false;
    view = "rules";
    excluded = [];
    hideTurns();
    invalidatePreview();
    byId("range-from").value = "";
    byId("range-to").value = "";
    byId("ai-progress").textContent = "";
    hideError("ai-error");
    setRunning(false);
  }

  function renderProviders() {
    var names = Object.keys(Ai.PROVIDERS);
    fillSelect(
      byId("provider"),
      names.map(function (name) {
        return [name, Ai.PROVIDERS[name].label];
      }),
      names[0]
    );
    setProvider();
  }

  function setProvider() {
    var provider = Ai.PROVIDERS[byId("provider").value];
    byId("model").value = provider.defaultModel;
    var list = byId("model-list");
    empty(list);
    provider.models.forEach(function (name) {
      var option = make("option");
      option.value = name;
      list.appendChild(option);
    });
    byId("key-help").textContent = "Sent only to " + provider.label + ", in a request header. Never stored. " + provider.keyHint + ".";
  }

  function forgetKey() {
    apiKey = "";
    byId("api-key").value = "";
    byId("key-status").textContent = "No key held.";
  }

  // ---- Wiring -----------------------------------------------------------

  function clearAll() {
    resetAi();
    forgetKey();
    sellers = [];
    words = Extract.defaultWords();
    crmFields = Extract.defaultFields();
    fieldRules = [];
    timelineRecords = [];
    maskTerms = [];
    byId("mask-on").checked = false;
    byId("mask-terms").value = "";
    hideError("mask-error");
    hideError("saved-error");
    hideError("timeline-error");
    renderTimeline();
    byId("call-title").value = "";
    byId("call-date").value = "";
    byId("transcript").value = "";
    byId("copy-box").hidden = true;
    byId("copy-text").value = "";
    showWords();
    showFields();
    transcriptChanged();
  }

  function loadExample() {
    resetAi();
    sellers = Sample.SELLERS.slice();
    words = Extract.defaultWords();
    words.lookFor = Sample.LOOK_FOR.slice();
    crmFields = Extract.defaultFields();
    fieldRules = [];
    byId("call-title").value = Sample.TITLE;
    byId("call-date").value = Sample.CALL_DATE;
    byId("transcript").value = Sample.TRANSCRIPT;
    showWords();
    showFields();
    transcriptChanged();
    setStatus("load-status", "Example loaded. The call, the people, the companies and every number in it are made up.");
  }

  renderProviders();
  showWords();
  showFields();
  transcriptChanged();
  renderTimeline();

  byId("load-example").addEventListener("click", loadExample);
  byId("clear").addEventListener("click", function () {
    clearAll();
    setStatus("load-status", "Everything cleared, the key included.");
  });

  byId("transcript").addEventListener("input", transcriptChanged);
  byId("call-title").addEventListener("input", settingsChanged);
  byId("call-date").addEventListener("input", settingsChanged);

  byId("commitment-words").addEventListener("input", readWords);
  byId("objection-words").addEventListener("input", readWords);
  byId("look-for").addEventListener("input", readWords);
  byId("crm-fields").addEventListener("input", readFields);

  byId("reset-words").addEventListener("click", function () {
    words = Extract.defaultWords();
    crmFields = Extract.defaultFields();
    fieldRules = [];
    showWords();
    showFields();
    settingsChanged();
  });

  byId("template-file").addEventListener("change", loadTemplate);
  byId("download-template").addEventListener("click", function () {
    saveFile(Template.serialize(crmFields, fieldRules), "application/json;charset=utf-8", TEMPLATE_NAME, "Field template downloaded.", "template-status");
  });

  byId("download-saved").addEventListener("click", saveNotes);
  byId("timeline-files").addEventListener("change", loadTimelineFiles);
  byId("timeline-example").addEventListener("click", loadExampleTimeline);
  byId("timeline-clear").addEventListener("click", function () {
    timelineRecords = [];
    hideError("timeline-error");
    renderTimeline();
    setStatus("timeline-status", "Timeline cleared.");
  });
  byId("timeline-copy").addEventListener("click", function () {
    copyText(Timeline.markdown(Timeline.build(timelineRecords), Report.escapeMarkdown), "Timeline copied as Markdown.", "Copy this timeline", "timeline-status", "timeline-copy-box");
  });

  byId("mask-on").addEventListener("change", invalidatePreview);
  byId("mask-terms").addEventListener("input", readMaskTerms);

  byId("notes-view").addEventListener("change", function () {
    view = byId("notes-view").value === "ai" ? "ai" : "rules";
    renderNotes();
  });

  byId("copy-md").addEventListener("click", function () {
    copyText(Report.buildMarkdown(shownNotes()), "Notes copied as Markdown.", "Copy this text", "copy-status");
  });

  // The draft is copied and nothing else: the page has no way to send it.
  byId("copy-followup").addEventListener("click", function () {
    var draft = shownNotes().followUp;
    if (draft.empty) return;
    copyText(draft.text, "Email draft copied. Nothing was sent.", "Copy this email draft", "followup-status");
  });

  byId("download-md").addEventListener("click", function () {
    saveFile(Report.buildMarkdown(shownNotes()), "text/markdown;charset=utf-8", MD_NAME, "Notes downloaded.", "copy-status");
  });

  byId("download-csv").addEventListener("click", function () {
    saveFile(Csv.build(shownNotes()), "text/csv;charset=utf-8", CSV_NAME, "CSV downloaded.", "copy-status");
  });

  byId("print").addEventListener("click", function () {
    window.print();
  });

  byId("provider").addEventListener("change", function () {
    setProvider();
    invalidatePreview();
  });

  byId("model").addEventListener("input", invalidatePreview);

  byId("api-key").addEventListener("input", function () {
    apiKey = byId("api-key").value;
    byId("key-status").textContent = apiKey === "" ? "No key held." : "A key is held in this page's memory until you reload or press Forget key.";
  });

  byId("forget-key").addEventListener("click", function () {
    forgetKey();
    if (apiKey === "") byId("key-status").textContent = "No key held.";
  });

  byId("show-turns").addEventListener("click", function () {
    if (turnsShown) hideTurns();
    else renderTurns();
  });
  byId("leave-out-range").addEventListener("click", leaveOutRange);
  byId("tick-all").addEventListener("click", function () {
    excluded = [];
    if (turnsShown) renderTurns();
    invalidatePreview();
    updatePlanNote();
  });

  byId("ai-preview").addEventListener("click", showPreview);
  byId("ai-send").addEventListener("click", sendPlan);
  byId("ai-stop").addEventListener("click", function () {
    if (active) active.stop();
  });
})();
