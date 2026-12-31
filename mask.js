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

  // An address such as name@host.example, found in two steps so that a
  // long line costs no more than its length: a run of the characters the
  // part before the "@" is written with, of any length, and then, right
  // after it, the "@" and a host with at least one dot. Letters and digits
  // of any script count, with their accents, and so do the invisible
  // characters that can sit inside a word.
  var LOCAL = /[\p{L}\p{N}\p{M}._%+\-\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]+/gu;
  var HOST = /@[\p{L}\p{N}\p{M}\-\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]+(?:\.[\p{L}\p{N}\p{M}\-\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]+)+/uy;
  // The marks a phone number is written with: spaces, brackets, dots,
  // slashes, a plus sign, and a hyphen or any of the dashes. An invisible
  // character between two digits is stepped over like a mark.
  var PHONE_RUN = /[\d ()./+\-\u2010-\u2015\u2212\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]+/g;
  // What may not stand right before a phone number: a letter, a digit of
  // another script, an @, a currency sign or a comma. Nor may a dot,
  // unless the dot only ends the word before, as in "Call.415-555-0134".
  var NOT_BEFORE = /[\p{L}\p{N}@$\u20ac\u00a3,]$/u;
  var NOT_BEFORE_DOT = /[\p{N}@$\u20ac\u00a3,.]$/u;
  // A percent sign right after it means it is a share, not a number to call.
  var NOT_AFTER = /^%/;
  // A day written with a four-digit year first or last, such as
  // 2026-12-18, 18.12.2026 or 12/18/2026. Not a phone number.
  var DAY = /^(\d{1,4})[./\-\u2010-\u2015\u2212](\d{1,2})[./\-\u2010-\u2015\u2212](\d{1,4})$/;
  // Text that already looks like one of the placeholders below.
  var TOKEN = /\[(EMAIL|PHONE|WORD) (\d{1,4})\]/gi;

  function isPlain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // ---- One form for a word however it is typed ----------------------------

  // Apostrophes and dashes each have many characters. extract.js reads
  // the first four apostrophes below as one for the word lists; the same
  // is done here, with a few more.
  var APOSTROPHES = /[\u2018\u2019\u201a\u201b\u2032\u2035\u02b9\u02bb\u02bc\u02bd\u0060\u00b4\uff07]/g;
  var HYPHENS = /[\u2010-\u2015\u2212\u2043\ufe58\ufe63\uff0d]/g;
  var INVISIBLE = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
  // One letter with the accents written after it, or accents alone.
  var CLUSTER = /[^\p{M}]\p{M}*|\p{M}+/gu;

  function foldPiece(piece) {
    return piece.replace(APOSTROPHES, "'").replace(HYPHENS, "-").replace(INVISIBLE, "").normalize("NFKD").toLowerCase().replace(/\u03c2/g, "\u03c3");
  }

  // `text` in the form listed words are compared in: small letters, one
  // apostrophe, one hyphen, accents written apart from their letters, and
  // nothing invisible. `from[i]` and `to[i]` say which characters of
  // `text` character i of the result stands for, so a place found in the
  // result can be replaced in the text as it was typed.
  function fold(text) {
    var out = "";
    var from = [];
    var to = [];
    var match;
    CLUSTER.lastIndex = 0;
    while ((match = CLUSTER.exec(text)) !== null) {
      var piece = match[0];
      var code = piece.length === 1 ? piece.charCodeAt(0) : -1;
      var folded = code >= 0x20 && code < 0x7f && code !== 0x60 ? (code >= 0x41 && code <= 0x5a ? String.fromCharCode(code + 32) : piece) : foldPiece(piece);
      for (var i = 0; i < folded.length; i++) {
        from.push(match.index);
        to.push(match.index + piece.length);
      }
      out += folded;
    }
    return { text: out, from: from, to: to };
  }

  function folded(text) {
    return fold(text).text;
  }

  function cleanTerm(value) {
    if (typeof value !== "string") return null;
    var text = value.replace(APOSTROPHES, "'").replace(HYPHENS, "-").replace(INVISIBLE, "").normalize("NFC").replace(/\s+/g, " ").trim();
    if (text.length < 2 || text.length > LIMITS.term) return null;
    // Letters, digits and a few marks. Each is only ever looked for as plain text.
    return /^[\p{L}\p{N}][\p{L}\p{N}\p{M} &+.'\/@_-]*$/u.test(text) ? text : null;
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
      if (seen.indexOf(folded(term)) !== -1) continue;
      seen.push(folded(term));
      terms.push(term);
    }
    return { ok: true, terms: terms };
  }

  function digits(text) {
    return text.replace(/\D/g, "").length;
  }

  // ---- Phone numbers --------------------------------------------------------

  // True for a day with a real month and day beside a four-digit year.
  function isDay(text) {
    var parts = DAY.exec(text);
    if (parts === null) return false;
    var year = parts[1].length === 4 ? parts[1] : parts[3].length === 4 ? parts[3] : "";
    if (year === "" || Number(year) < 1900 || Number(year) > 2099) return false;
    var first = Number(parts[1].length === 4 ? parts[2] : parts[1]);
    var second = Number(parts[1].length === 4 ? parts[3] : parts[2]);
    if ((parts[1].length === 4 ? parts[3] : parts[1]).length > 2) return false;
    if (first < 1 || second < 1 || first > 31 || second > 31) return false;
    return first <= 12 || second <= 12;
  }

  // Each group of digits in text[from, to) as { from, to, plus, open }:
  // `from` takes in a "(" or a "+" written right before the digits.
  function digitGroups(text, from, to) {
    var groups = [];
    var at = from;
    while (at < to) {
      var code = text.charCodeAt(at);
      if (code < 48 || code > 57) {
        at++;
        continue;
      }
      var end = at;
      while (end < to && text.charCodeAt(end) >= 48 && text.charCodeAt(end) <= 57) end++;
      var start = at;
      var open = start > from && text[start - 1] === "(";
      if (open) start--;
      var plus = start > from && text[start - 1] === "+";
      if (plus) start--;
      groups.push({ digits: at, from: start, to: end, plus: plus, open: open });
      at = end;
    }
    return groups;
  }

  // What to replace among groups[a..b] of one run, added to `found`.
  // The run is taken apart at its spaces. A part that is a day stays and
  // divides the run. Between days, a stretch of parts with 7 or more
  // digits in all is replaced, however long it is: a long card or account
  // number is hidden like a phone number, since hiding too much is the
  // safe mistake. Numbers side by side get a placeholder each where one
  // can be told from the next: a part with 7 or more digits of its own
  // is one by itself, and a part that opens with a plus sign or a bracket
  // starts a new one once the number before it has 7 digits. A piece left with
  // fewer than 7 digits is joined to its neighbour, so nothing of a
  // stretch that is replaced stays behind.
  function phonesIn(text, groups, a, b, found) {
    function piece(i, j) {
      return text.slice(groups[i].from, groups[j].to);
    }
    // The parts with white space between them, as [first group, last group].
    var parts = [];
    for (var i = a; i <= b; i++) {
      if (i > a && !/\s/.test(text.slice(groups[i - 1].to, groups[i].from))) parts[parts.length - 1][1] = i;
      else parts.push([i, i]);
    }
    var stretch = [];
    function close() {
      if (stretch.length > 0 && digits(piece(stretch[0][0], stretch[stretch.length - 1][1])) >= 7) {
        var pieces = [];
        stretch.forEach(function (part, at) {
          var last = pieces[pieces.length - 1];
          var lead = groups[part[0]];
          var alone = digits(piece(part[0], part[1])) >= 7;
          var fresh = at === 0 || alone || last[2] || ((lead.plus || lead.open) && digits(piece(last[0], last[1])) >= 7);
          if (fresh) pieces.push([part[0], part[1], alone]);
          else last[1] = part[1];
        });
        var joined = [];
        pieces.forEach(function (one) {
          var before = joined[joined.length - 1];
          if (before && (digits(piece(before[0], before[1])) < 7 || digits(piece(one[0], one[1])) < 7)) before[1] = one[1];
          else joined.push(one);
        });
        joined.forEach(function (one) {
          found.push({ from: groups[one[0]].from, to: groups[one[1]].to, kind: "phone" });
        });
      }
      stretch = [];
    }
    parts.forEach(function (part) {
      if (isDay(piece(part[0], part[1]))) close();
      else stretch.push(part);
    });
    close();
  }

  function phones(text, found) {
    var match;
    PHONE_RUN.lastIndex = 0;
    while ((match = PHONE_RUN.exec(text)) !== null) {
      var groups = digitGroups(text, match.index, match.index + match[0].length);
      if (groups.length === 0) continue;
      var end = groups.length - 1;
      if (NOT_AFTER.test(text.slice(groups[end].to, groups[end].to + 2))) end--;
      var a = 0;
      while (a <= end) {
        var lead = text.slice(Math.max(0, groups[a].digits - 2), groups[a].digits);
        // After a dot, only the first digits of the run may start a number,
        // and only when the run does not follow a figure or a currency sign.
        var blocked = NOT_BEFORE.test(lead) || (/\.$/.test(lead) && (a > 0 || NOT_BEFORE_DOT.test(text.slice(Math.max(0, match.index - 2), match.index))));
        if (blocked) {
          a++;
          continue;
        }
        phonesIn(text, groups, a, end, found);
        break;
      }
    }
  }

  // Every piece of `text` to replace, as { from, to, kind }, in order,
  // with pieces that overlap joined into one so no part of either is
  // left behind.
  function spans(text, terms) {
    var found = [];
    var match;
    TOKEN.lastIndex = 0;
    while ((match = TOKEN.exec(text)) !== null) found.push({ from: match.index, to: match.index + match[0].length, kind: "word" });
    LOCAL.lastIndex = 0;
    while ((match = LOCAL.exec(text)) !== null) {
      HOST.lastIndex = match.index + match[0].length;
      var host = HOST.exec(text);
      if (host === null) continue;
      found.push({ from: match.index, to: host.index + host[0].length, kind: "email" });
      LOCAL.lastIndex = host.index + host[0].length;
    }
    phones(text, found);
    if (terms.length > 0) {
      var small = fold(text);
      terms.forEach(function (term) {
        var needle = folded(term);
        if (needle === "") return;
        var at = small.text.indexOf(needle);
        while (at !== -1) {
          var end = at + needle.length;
          // Whole words only: "ann" is not replaced inside "annual".
          if (!/[\p{L}\p{N}\p{M}]$/u.test(small.text.slice(Math.max(0, at - 2), at)) && !/^[\p{L}\p{N}\p{M}]/u.test(small.text.slice(end, end + 2))) found.push({ from: small.from[at], to: small.to[end - 1], kind: "word" });
          at = small.text.indexOf(needle, at + 1);
        }
      });
    }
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

  // ---- Text that a cap cut short ------------------------------------------

  var PHONE_MARK = /[\d ()./+\-\u2010-\u2015\u2212\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;

  // `text` ends where a cap cut it, so its end may be the start of
  // something that would have been replaced had it been whole. This
  // returns the text without that end: the last word, which may be
  // unfinished, then any digits and phone marks left at the end, then any
  // words that begin a listed phrase, again and again until nothing of
  // the kind is left. What is taken off is not sent.
  function trimCut(value, terms) {
    var out = String(value === null || value === undefined ? "" : value);
    var list = Array.isArray(terms) ? terms : [];
    var needles = list.map(folded);
    var end = out.length;
    while (end > 0 && /\s/.test(out[end - 1])) end--;
    while (end > 0 && !/\s/.test(out[end - 1])) end--;
    for (;;) {
      while (end > 0 && /\s/.test(out[end - 1])) end--;
      var before = end;
      // Digits and the marks a phone number is written with.
      var run = end;
      var hasDigit = false;
      while (run > 0 && PHONE_MARK.test(out[run - 1])) {
        run--;
        if (out.charCodeAt(run) >= 48 && out.charCodeAt(run) <= 57) hasDigit = true;
      }
      if (hasDigit) end = run;
      else {
        // Whole words that are the first words of a listed phrase.
        var start = Math.max(0, end - 8 * LIMITS.term);
        var tail = fold(out.slice(start, end));
        for (var i = 0; i < needles.length; i++) {
          var needle = needles[i];
          for (var k = Math.min(needle.length - 1, tail.text.length); k >= 1; k--) {
            if (needle[k] !== " " || !tail.text.endsWith(needle.slice(0, k))) continue;
            var at = tail.text.length - k;
            if (/[\p{L}\p{N}\p{M}]$/u.test(tail.text.slice(Math.max(0, at - 2), at))) continue;
            end = Math.min(end, start + tail.from[at]);
            break;
          }
        }
      }
      if (end === before) break;
    }
    return out.slice(0, end);
  }

  // The turns with the end of each cut one trimmed. `cut` is a list of
  // the numbers of turns whose text was cut short by a cap. A turn with
  // nothing left is left out. Returns { turns, trimmed }, where `trimmed`
  // is how many characters were taken off. This runs before apply, so
  // what apply masks holds no unfinished end.
  function trimTurns(turns, terms, cut) {
    var numbers = Array.isArray(cut) ? cut : [];
    var trimmed = 0;
    var out = [];
    (Array.isArray(turns) ? turns : []).forEach(function (turn) {
      if (numbers.indexOf(turn.n) === -1) {
        out.push(turn);
        return;
      }
      var text = String(turn.text === null || turn.text === undefined ? "" : turn.text);
      var kept = trimCut(text, terms);
      trimmed += text.length - kept.length;
      if (kept !== "") out.push({ n: turn.n, speaker: turn.speaker, time: turn.time, text: kept });
    });
    return { turns: out, trimmed: trimmed };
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
    trimCut: trimCut,
    trimTurns: trimTurns,
    fold: fold,
    newState: newState,
    apply: apply,
    restore: restore,
    summary: summary,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesMask = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
