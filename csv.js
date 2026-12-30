// Writes the CSV of the suggested field updates and the next steps, with
// the talk time table below them when the notes carry one.
// Pure data in, pure text out: no DOM and no network. This file is never
// given an API key.
(function (root) {
  "use strict";

  var FILE_NAME = "call-transcript-to-crm-notes.csv";
  var HEADER = ["Type", "Field or step", "Suggested value", "Owner", "Due", "Supporting quote", "Speaker", "Timestamp", "Basis"];

  var TALK_HEADER = ["Talk time by speaker", "Turns", "Words", "Share of words", "Share of time", "Longest turn in words", "Longest turn at", "Basis"];

  // One line of text, cut to a sane length.
  function flat(value) {
    var text = String(value === null || value === undefined ? "" : value)
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return text.length > 1000 ? text.slice(0, 1000) : text;
  }

  // Spreadsheet programs run a cell as a formula if it starts with one of
  // these characters. A leading apostrophe makes them treat it as plain
  // text instead. Every cell is text here, so every cell is checked.
  function safeCell(value) {
    var text = flat(value);
    return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  }

  function quote(text) {
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  // Writes rows as CSV text. Every cell goes through safeCell.
  function serialize(rows) {
    return rows
      .map(function (row) {
        return row
          .map(function (value) {
            return quote(safeCell(value));
          })
          .join(",");
      })
      .join("\r\n");
  }

  // The rows for one set of notes from notes.js. Only lines whose quote is
  // in the transcript are written: anything a model gave with a quote that
  // was not found is left out, and so is a field with no suggested value.
  function rows(notes) {
    var out = [HEADER];
    if (!notes || notes.empty) return out;
    var basis = notes.mode === "ai" ? "Model, quote found in the transcript" : "Rule match, quoted from the transcript";
    notes.sections.forEach(function (part) {
      if (part.id === "fields")
        part.table.forEach(function (row) {
          if (row.needs) return;
          out.push(["Field update", row.field, row.value, "", "", row.quote, row.speaker, row.time, basis]);
        });
      if (part.id === "steps")
        part.items.forEach(function (item) {
          out.push(["Next step", item.text !== "" ? item.text : item.quote, "", item.owner, item.due, item.quote, item.speaker, item.time, basis]);
        });
    });
    // The talk time table goes below the rest, after an empty row, under
    // its own header. Notes made without it have none.
    var talk = notes.talk;
    if (talk && !talk.empty && talk.named && Array.isArray(talk.rows) && talk.rows.length > 0) {
      out.push([]);
      out.push(TALK_HEADER);
      talk.rows.forEach(function (row) {
        out.push([row.speaker, row.turns, row.words, row.wordShare, talk.timed ? row.timeShare : "", row.longestWords, row.longestWhere, "Counted from the transcript"]);
      });
    }
    return out;
  }

  function build(notes) {
    return serialize(rows(notes)) + "\r\n";
  }

  var api = { FILE_NAME: FILE_NAME, HEADER: HEADER, TALK_HEADER: TALK_HEADER, safeCell: safeCell, serialize: serialize, rows: rows, build: build };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesCsv = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
