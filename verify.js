// Checks a quote a model returned against the turns that were sent to it.
// Pure text in, pure data out: no DOM and no network.
//
// A model can write a "quote" that reads well and was never said on the
// call. This file is how the page tells the two apart. A quote passes only
// if, after the small clean-up below, it is a piece of one turn that
// starts and ends on whole words.
(function (root) {
  "use strict";

  // A quote shorter than this, once cleaned, is too short to mean anything:
  // a few letters would be found in almost any transcript.
  var MIN_CHARS = 8;

  var REASONS = {
    missing: "Not found in the transcript.",
    short: "The quote is too short to check, so it is treated as not found.",
    empty: "No quote was given, so there is nothing to check.",
  };

  // What is ignored when comparing: capitals, runs of space and line
  // breaks, and the difference between curly and straight quote marks and
  // between kinds of dash. Nothing else. A changed word is a changed quote.
  function normalize(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/[\u2018\u2019\u201a\u201b\u2032]/g, "'")
      .replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\u2026/g, "...")
      .replace(/[\u0000-\u001f\u007f-\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f-\u206f\u3000\ufeff]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  // The quote without marks a model tends to wrap around it: quote marks at
  // both ends, and dots at either end that stand for words left out.
  function core(quote) {
    var text = normalize(quote);
    text = text.replace(/^(?:\.\.\.)+\s*/, "").replace(/\s*(?:\.\.\.)+$/, "");
    if (text.length > 1 && /^["']/.test(text) && text.charAt(text.length - 1) === text.charAt(0)) text = text.slice(1, -1).trim();
    return text;
  }

  // Turns ready to search: each text cleaned once. A turn is
  // { n, speaker, time, text }.
  function prepare(turns) {
    return (Array.isArray(turns) ? turns : []).map(function (turn) {
      return {
        n: turn && typeof turn.n === "number" ? turn.n : 0,
        speaker: String(turn && turn.speaker !== undefined ? turn.speaker : ""),
        time: String(turn && turn.time !== undefined ? turn.time : ""),
        text: normalize(turn ? turn.text : ""),
      };
    });
  }

  // A letter, a digit or a mark that joins the letter before it, in any script.
  var WORD_END = /[\p{L}\p{N}]$/u;
  var WORD_START = /^[\p{L}\p{N}\p{M}]/u;

  // The place of `text` in `hay` as whole words, or -1. The character
  // before the match and the one after it must each be the edge of the
  // string or something other than a letter or a digit, so "able to sign"
  // is not found inside "unable to sign", nor "125" inside "1250".
  // Two characters are looked at on each side, since one letter can take two.
  function wholeIndex(hay, text) {
    var at = hay.indexOf(text);
    while (at !== -1) {
      var end = at + text.length;
      if (!WORD_END.test(hay.slice(Math.max(0, at - 2), at)) && !WORD_START.test(hay.slice(end, end + 2))) return at;
      at = hay.indexOf(text, at + 1);
    }
    return -1;
  }

  // Looks for one quote. `prepared` comes from prepare().
  // Returns { found, turn, reason }:
  //   found   true when the quote is a piece of one turn, as whole words
  //   turn    the position in `prepared` of the first turn that holds it, or -1
  //   reason  fixed text saying why it was not found, or ""
  // A quote that runs across two turns is not found: no one person said it.
  function check(quote, prepared) {
    var text = core(quote);
    if (text === "") return { found: false, turn: -1, reason: REASONS.empty };
    if (text.length < MIN_CHARS) return { found: false, turn: -1, reason: REASONS.short };
    for (var i = 0; i < prepared.length; i++) {
      if (wholeIndex(prepared[i].text, text) !== -1) return { found: true, turn: i, reason: "" };
    }
    return { found: false, turn: -1, reason: REASONS.missing };
  }

  // True when the words appear in a turn, as whole words, or in the name
  // of a speaker. Used for a person's name.
  function mentions(words, prepared) {
    var text = normalize(words);
    if (text.length < 2) return false;
    for (var i = 0; i < prepared.length; i++) {
      if (wholeIndex(prepared[i].text, text) !== -1) return true;
      if (wholeIndex(normalize(prepared[i].speaker), text) !== -1) return true;
    }
    return false;
  }

  var api = { MIN_CHARS: MIN_CHARS, REASONS: REASONS, normalize: normalize, core: core, prepare: prepare, wholeIndex: wholeIndex, check: check, mentions: mentions };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesVerify = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
