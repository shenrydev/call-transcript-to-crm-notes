// Builds the Markdown text of the notes, for the copy button and the
// download. Pure data in, pure text out: no DOM and no network.
// Every value that came from the transcript or a model is escaped before
// it goes into Markdown, so it cannot add Markdown or HTML, start a
// heading or become a link. This file is never given an API key.
(function (root) {
  "use strict";

  var TITLE = "Call notes";
  var FILE_NAME = "call-transcript-to-crm-notes.md";
  var FOOTER = "Built only from the pasted transcript. Nothing was fetched or looked up.";
  var EMPTY = "No transcript was pasted, so there are no notes.";

  // Cuts text to a limit without splitting a character in two.
  function cut(text, limit) {
    if (text.length <= limit) return text;
    var kept = text.slice(0, limit);
    var last = kept.charCodeAt(kept.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) kept = kept.slice(0, -1);
    return kept + "...";
  }

  // Makes one value safe to place in Markdown. Backslash goes first so the
  // escapes added after it are not escaped again.
  function escapeMarkdown(value, limit) {
    var text = String(value === undefined || value === null ? "" : value);
    text = text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
    text = cut(text, limit > 0 ? limit : 400);
    return text
      .replace(/\\/g, "\\\\")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/[|`*_\[\]~#!]/g, "\\$&")
      .replace(/^([-+=]|\d+[.)])/, "\\$1")
      .replace(/\b(https?|ftp|mailto|javascript|data|file|vbscript):/gi, "$1\\:")
      .replace(/\bwww\./gi, function (match) {
        return match.slice(0, 3) + "\\.";
      });
  }

  var esc = escapeMarkdown;

  function itemLines(item) {
    var head = "";
    if (item.label) head += "**" + esc(item.label, 60) + ":** ";
    if (item.text) head += esc(item.text, 900);
    var quote = item.quote ? '"' + esc(item.quote, 400) + '"' : "";
    var from = item.where ? " (" + esc(item.where, 120) + ")" : "";
    var lines = [];
    if (head !== "") {
      lines.push("- " + head);
      if (quote !== "") lines.push("  - " + quote + from);
    } else lines.push("- " + quote + from);
    if (item.detail) lines.push("  - " + esc(item.detail, 400));
    if (item.reason) lines.push("  - " + esc(item.reason, 200));
    return lines;
  }

  // The notes as Markdown. `notes` comes from notes.js.
  function buildMarkdown(notes) {
    var lines = ["# " + TITLE + (notes.title !== "" ? ": " + esc(notes.title, 120) : ""), ""];
    if (notes.empty) {
      lines.push(EMPTY, "");
      return lines.join("\n");
    }
    lines.push("_" + esc(notes.note, 600) + "_", "");
    lines.push("**Call date:** " + (notes.callDate !== "" ? esc(notes.callDate, 20) : "not set"), "");
    lines.push("**Transcript:** " + esc(notes.meta, 300), "");
    if (notes.sellers.length > 0)
      lines.push(
        "**Seller's side:** " +
          notes.sellers
            .map(function (name) {
              return esc(name, 80);
            })
            .join("; "),
        ""
      );
    if (notes.unverified && notes.unverified.items.length > 0) {
      lines.push("## " + notes.unverified.title, "", "_" + esc(notes.unverified.note, 600) + "_", "");
      notes.unverified.items.forEach(function (item) {
        itemLines(item).forEach(function (line) {
          lines.push(line);
        });
      });
      lines.push("");
    }
    notes.sections.forEach(function (part) {
      lines.push("## " + part.title, "");
      if (part.note !== "") lines.push("_" + esc(part.note, 700) + "_", "");
      if (part.needs) return;
      if (part.table !== null) {
        lines.push("| Field | Suggested value | Supporting quote |", "|---|---|---|");
        part.table.forEach(function (row) {
          lines.push(
            "| " + esc(row.field, 60) + " | " + (row.needs ? esc(row.note, 120) : esc(row.value, 400)) + " | " +
              (row.needs ? "" : '"' + esc(row.quote, 400) + '" (' + esc(row.where, 120) + ")") + " |"
          );
        });
        lines.push("");
        return;
      }
      if (part.items.length === 0 && part.facts.length === 0) lines.push("Nothing found.", "");
      part.items.forEach(function (item) {
        itemLines(item).forEach(function (line) {
          lines.push(line);
        });
      });
      if (part.items.length > 0) lines.push("");
      part.facts.forEach(function (fact) {
        lines.push(
          "**" + esc(fact.label, 60) + ":** " +
            fact.values
              .map(function (value) {
                return esc(value.text, 120) + " (" + esc(value.source, 120) + ")";
              })
              .join("; "),
          ""
        );
      });
    });
    lines.push("---", "", FOOTER, "");
    return lines.join("\n");
  }

  var api = { TITLE: TITLE, FILE_NAME: FILE_NAME, FOOTER: FOOTER, EMPTY: EMPTY, escapeMarkdown: escapeMarkdown, buildMarkdown: buildMarkdown };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesReport = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
