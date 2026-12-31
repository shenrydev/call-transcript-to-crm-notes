// Masking for the optional AI mode: replaces email addresses, phone
// numbers and words the user lists with placeholders in what is sent, and
// puts the real text back into the notes once a reply has been checked.
// Pure data in, pure data out: no DOM and no network. This file is never
// given an API key, and it sends nothing.
//
// What it finds is found by pattern, and that is all it finds. It does
// not know what a name is. A person or a company named in running text is
// sent as it stands unless the user lists it.
(function (root) {
  "use strict";

  var LIMITS = {
    // The extra words: how many, and how long each may be.
    terms: 40,
    term: 60,
    // The most different things one request may have replaced.
    entries: 500,
  };

  var LABELS = { email: "EMAIL", phone: "PHONE", word: "WORD" };

  var NAMES_NOTE =
    "Names in running text are not detected. A person, a company or a product named in a turn is sent as it stands unless you list it as an extra word. " +
    "Email addresses and phone numbers are found by pattern, so one written in an unusual way can be missed. Read the preview before you send it.";

  var MESSAGES = {
    terms:
      "That list has a part that is not accepted. Use up to " + LIMITS.terms + " words or short phrases, each 2 to " + LIMITS.term + " characters of letters, digits and spaces, with commas between them.",
    many: "There are more than " + LIMITS.entries + " different things to replace in these turns, which is more than one request may hold. Leave out some turns.",
  };

  // An address such as name@host.example. Letters without accents only.
  var EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63})+/g;
  // A run of digits with the marks a phone number is written with. What
  // it finds is then counted: 7 to 15 digits make a phone number.
  var PHONE = /(?<![\p{L}\p{N}@$\u20ac\u00a3.,])\+?\(?\d[\d ().\-]{5,22}\d(?![\p{L}\p{N}%])/gu;
  // A day written with dashes or dots, such as 2026-12-18. Not a phone number.
  var DAY = /^\d{1,4}[-.]\d{1,2}[-.]\d{1,4}$/;
  // Text that already looks like one of the placeholders below.
  var TOKEN = /\[(EMAIL|PHONE|WORD) (\d{1,4})\]/gi;

  function isPlain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // Small letters, with the length of the text kept, so a place found in
  // the result is the same place in the text.
  function lower(text) {
    return text.replace(/\p{Lu}/gu, function (letter) {
      var small = letter.toLowerCase();
      return small.length === letter.length ? small : letter;
    });
  }

  function cleanTerm(value) {
    if (typeof value !== "string") return null;
    var text = value.replace(/\s+/g, " ").trim();
    if (text.length < 2 || text.length > LIMITS.term) return null;
    // Letters, digits and a few marks. Each is only ever looked for as plain text.
    return /^[\p{L}\p{N}][\p{L}\p{N} &+.'\/@_-]*$/u.test(text) ? text : null;
  }

  // Reads the typed list of extra words: words or short phrases with
  // commas or line breaks between them. An empty list is fine.
  // Returns { ok, terms } or { ok: false, message }.
  function parseTerms(text) {
    var bad = { ok: false, message: MESSAGES.terms };
    if (typeof text !== "string") return bad;
    var parts = text
      .split(/[,\n]/)
      .map(function (part) {
        return part.trim();
      })
      .filter(function (part) {
        return part !== "";
      });
    if (parts.length > LIMITS.terms) return bad;
    var terms = [];
    var seen = [];
    for (var i = 0; i < parts.length; i++) {
      var term = cleanTerm(parts[i]);
      if (term === null) return bad;
      if (seen.indexOf(lower(term)) !== -1) continue;
      seen.push(lower(term));
      terms.push(term);
    }
    return { ok: true, terms: terms };
  }

  function digits(text) {
    return text.replace(/\D/g, "").length;
  }

  // Every piece of `text` to replace, as { from, to, kind }, in order,
  // with pieces that overlap joined into one so no part of either is
  // left behind.
  function spans(text, terms) {
    var found = [];
    var match;
    TOKEN.lastIndex = 0;
    while ((match = TOKEN.exec(text)) !== null) found.push({ from: match.index, to: match.index + match[0].length, kind: "word" });
    EMAIL.lastIndex = 0;
    while ((match = EMAIL.exec(text)) !== null) found.push({ from: match.index, to: match.index + match[0].length, kind: "email" });
    PHONE.lastIndex = 0;
    while ((match = PHONE.exec(text)) !== null) {
      var count = digits(match[0]);
      if (count < 7 || count > 15 || DAY.test(match[0])) continue;
      found.push({ from: match.index, to: match.index + match[0].length, kind: "phone" });
    }
    var small = lower(text);
    terms.forEach(function (term) {
      var needle = lower(term);
      var at = small.indexOf(needle);
      while (at !== -1) {
        var end = at + needle.length;
        // Whole words only: "ann" is not replaced inside "annual".
        if (!/[\p{L}\p{N}]$/u.test(small.slice(Math.max(0, at - 2), at)) && !/^[\p{L}\p{N}\p{M}]/u.test(small.slice(end, end + 2))) found.push({ from: at, to: end, kind: "word" });
        at = small.indexOf(needle, at + 1);
      }
    });
    found.sort(function (a, b) {
      return a.from - b.from || b.to - a.to;
    });
    var joined = [];
    found.forEach(function (span) {
      var last = joined[joined.length - 1];
      if (last && span.from < last.to) last.to = Math.max(last.to, span.to);
      else joined.push({ from: span.from, to: span.to, kind: span.kind });
    });
    return joined;
  }

  // A fresh record of what has been replaced by what.
  function newState(terms) {
    return { terms: Array.isArray(terms) ? terms : [], entries: [], next: { email: 0, phone: 0, word: 0 }, over: false };
  }

  function tokenFor(state, kind, original) {
    for (var i = 0; i < state.entries.length; i++) if (state.entries[i].kind === kind && state.entries[i].original === original) return state.entries[i].token;
    if (state.entries.length >= LIMITS.entries) {
      state.over = true;
      return "[" + LABELS[kind] + "]";
    }
    state.next[kind]++;
    var token = "[" + LABELS[kind] + " " + state.next[kind] + "]";
    state.entries.push({ token: token, kind: kind, original: original });
    return token;
  }

  // One text with every piece found in it replaced by its placeholder.
  function maskText(value, state) {
    var text = String(value === null || value === undefined ? "" : value);
    var found = spans(text, state.terms);
    if (found.length === 0) return text;
    var out = "";
    var at = 0;
    found.forEach(function (span) {
      out += text.slice(at, span.from) + tokenFor(state, span.kind, text.slice(span.from, span.to));
      at = span.to;
    });
    return out + text.slice(at);
  }

  // Masks everything one request would hold that came from the page: the
  // text and the speaker of each turn, the seller names and the field
  // names. `turns` is the list from Ai.turnFields and `input` is
  // { callDate, sellers, crmFields }. Returns
  //   { ok, turns, input, entries, counts } or { ok: false, message }.
  // One piece of text gets the same placeholder everywhere it appears.
  function apply(turns, input, terms) {
    var state = newState(terms);
    var outTurns = (Array.isArray(turns) ? turns : []).map(function (turn) {
      return { n: turn.n, speaker: maskText(turn.speaker, state), time: turn.time, text: maskText(turn.text, state) };
    });
    function list(values) {
      return (Array.isArray(values) ? values : []).map(function (value) {
        return maskText(value, state);
      });
    }
    var outInput = { callDate: input && typeof input.callDate === "string" ? input.callDate : "", sellers: list(input && input.sellers), crmFields: list(input && input.crmFields) };
    if (state.over) return { ok: false, message: MESSAGES.many };
    var counts = { email: state.next.email, phone: state.next.phone, word: state.next.word };
    return { ok: true, turns: outTurns, input: outInput, entries: state.entries, counts: counts };
  }

  function restoreText(text, entries) {
    return text.replace(TOKEN, function (found, label, number) {
      var token = "[" + label.toUpperCase() + " " + number + "]";
      for (var i = 0; i < entries.length; i++) if (entries[i].token === token) return entries[i].original;
      return found;
    });
  }

  // A copy of `value` with every placeholder in every text put back to
  // what it stood for. A placeholder that was never handed out is left as
  // it is. Each text is gone over once, so what is put back is not read again.
  function restore(value, entries, depth) {
    var level = typeof depth === "number" ? depth : 0;
    var list = Array.isArray(entries) ? entries : [];
    if (typeof value === "string") return restoreText(value, list);
    if (level > 12) return value;
    if (Array.isArray(value))
      return value.map(function (item) {
        return restore(item, list, level + 1);
      });
    if (isPlain(value)) {
      var out = {};
      Object.keys(value).forEach(function (name) {
        if (name === "__proto__") return;
        out[name] = restore(value[name], list, level + 1);
      });
      return out;
    }
    return value;
  }

  // What one masked request replaced, in plain words.
  function summary(counts) {
    function some(count, one, many) {
      return count + " " + (count === 1 ? one : many);
    }
    return some(counts.email, "email address", "email addresses") + ", " + some(counts.phone, "phone number", "phone numbers") + " and " + some(counts.word, "listed word or phrase", "listed words or phrases");
  }

  var api = {
    LIMITS: LIMITS,
    LABELS: LABELS,
    NAMES_NOTE: NAMES_NOTE,
    MESSAGES: MESSAGES,
    parseTerms: parseTerms,
    spans: spans,
    maskText: maskText,
    newState: newState,
    apply: apply,
    restore: restore,
    summary: summary,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesMask = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
