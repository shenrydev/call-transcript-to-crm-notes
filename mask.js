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

  // The characters that show nothing and can sit inside a word or a
  // number: soft hyphens, joiners, direction marks, variation selectors,
  // tag characters and the fillers. The same list is written out in every
  // pattern below that steps over them.
  //
  // An address such as name@host.example, found in two steps so that a
  // long line costs no more than its length: a run of the characters the
  // part before the "@" may be written with, of any length, and then,
  // right after it, the "@" and a host with at least one dot. The part
  // before the "@" takes in every character back to white space or to a
  // mark that cannot be part of an address: a bracket, a double quote, a
  // comma, a semicolon, a colon, a backslash or another "@". An
  // apostrophe, a slash, an equals sign and the like are legal there, so
  // they are taken in, and so are letters and digits of any script.
  var LOCAL = /(?:[^\s<>()\[\]",;:@\\\u201c\u201d\u201e\u00ab\u00bb\uff0c\uff1b\uff1a\uff08\uff09\uff1c\uff1e\u3001\u3002\u300c\u300d]|\ufeff)+/gu;
  var HOST = /@[\p{L}\p{N}\p{M}_\-\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]+(?:\.[\p{L}\p{N}\p{M}_\-\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]+)+/uy;
  // The marks a number is written with: spaces, brackets, dots, slashes,
  // a plus sign, a comma, and a hyphen or any of the dashes. An invisible
  // character between two digits is stepped over like a mark.
  var PHONE_RUN = /[\d \t\u00a0\u2000-\u200a\u202f\u205f\u3000()./+,\-\u2010-\u2015\u2212\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]+/gu;
  var PHONE_HEAD = /[\d \t\u00a0\u2000-\u200a\u202f\u205f\u3000()./+,\-\u2010-\u2015\u2212\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]+/uy;
  // A figure written out plainly: digits, or digits in groups of three
  // with commas between them, and then perhaps a dot and more digits.
  var THOUSANDS = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
  var FIGURE = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
  // Digits, one dot, and one or two digits more, as in 1250000.50.
  var DECIMAL = /^\d+\.\d{1,2}$/;
  var CURRENCY = /^\p{Sc}$/u;
  var PERCENT = /^[%\uff05]$/;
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
  var INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu;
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

  // The character that ends right before `at`, or "" at the start. Two
  // code units when they are one character.
  function before(text, at) {
    if (at <= 0) return "";
    var low = text.charCodeAt(at - 1);
    if (at >= 2 && low >= 0xdc00 && low <= 0xdfff) {
      var high = text.charCodeAt(at - 2);
      if (high >= 0xd800 && high <= 0xdbff) return text.slice(at - 2, at);
    }
    return text[at - 1];
  }

  // The character that starts at `at`, or "" at the end.
  function after(text, at) {
    return at < text.length ? String.fromCodePoint(text.codePointAt(at)) : "";
  }

  function invisible(one) {
    INVISIBLE.lastIndex = 0;
    return one !== "" && INVISIBLE.test(one);
  }

  // The nearest character before `at` that shows, and the nearest after.
  function shownBefore(text, at) {
    var one = before(text, at);
    while (invisible(one)) {
      at -= one.length;
      one = before(text, at);
    }
    return one;
  }

  function shownAfter(text, at) {
    var one = after(text, at);
    while (invisible(one)) {
      at += one.length;
      one = after(text, at);
    }
    return one;
  }

  function bare(text) {
    return text.replace(INVISIBLE, "");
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

  // True when text[from, to), a stretch of digits and marks that begins
  // and ends with a digit, is as a whole one figure that is no number to
  // call: digits in groups of three with commas, an amount with a
  // currency sign right before it, a share with a percent sign right
  // after it, or digits, one dot and one or two digits more. A stretch
  // that is only partly such a figure is not one, so it is never left
  // half replaced.
  function isFigure(text, from, to) {
    var body = bare(text.slice(from, to));
    if (THOUSANDS.test(body) || DECIMAL.test(body)) return true;
    if (!FIGURE.test(body)) return false;
    return CURRENCY.test(shownBefore(text, from)) || PERCENT.test(shownAfter(text, to));
  }

  // What to replace among groups[a..b] of one run, added to `found`.
  // The run is taken apart at its spaces and commas. A part that is a day
  // stays and divides the run. Between days, a stretch of parts with 7 or
  // more digits in all is replaced whole, however long it is and whatever
  // stands right before it: a long card or account number is hidden like
  // a phone number, since hiding too much is the safe mistake. The one
  // stretch that stays is a stretch that is, as a whole, one plain figure
  // (see isFigure). Numbers side by side get a placeholder each where one
  // can be told from the next: a part with 7 or more digits of its own
  // is one by itself, and a part that opens with a plus sign or a bracket
  // starts a new one once the number before it has 7 digits. A piece left with
  // fewer than 7 digits is joined to its neighbour, so nothing of a
  // stretch that is replaced stays behind.
  function phonesIn(text, groups, a, b, found) {
    function piece(i, j) {
      return text.slice(groups[i].from, groups[j].to);
    }
    // The parts with a space or a comma between them, as [first group, last group].
    var parts = [];
    for (var i = a; i <= b; i++) {
      if (i > a && !/[\s,]/.test(text.slice(groups[i - 1].to, groups[i].from))) parts[parts.length - 1][1] = i;
      else parts.push([i, i]);
    }
    var stretch = [];
    function close() {
      if (stretch.length > 0 && digits(piece(stretch[0][0], stretch[stretch.length - 1][1])) >= 7 && !isFigure(text, groups[stretch[0][0]].digits, groups[stretch[stretch.length - 1][1]].to)) {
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
          var prior = joined[joined.length - 1];
          if (prior && (digits(piece(prior[0], prior[1])) < 7 || digits(piece(one[0], one[1])) < 7)) prior[1] = one[1];
          else joined.push(one);
        });
        joined.forEach(function (one) {
          var from = groups[one[0]].from;
          var to = groups[one[1]].to;
          // Brackets stay in pairs: a closing one right after is taken in,
          // and an opening one with nothing to close it is left outside.
          var inside = text.slice(from, to);
          if (inside.split("(").length > inside.split(")").length) {
            if (text[to] === ")") to++;
            else if (groups[one[0]].open) from = groups[one[0]].digits;
          }
          found.push({ from: from, to: to, kind: "phone" });
        });
      }
      stretch = [];
    }
    parts.forEach(function (part) {
      // A day is told by its digits, without a bracket or a plus before them.
      if (isDay(text.slice(groups[part[0]].digits, groups[part[1]].to))) close();
      else stretch.push(part);
    });
    close();
  }

  // A comma with no space beside it holds a run together, as in
  // 1,200,000. A comma with a space ends the run, as in "12, 415-555-0134".
  function phones(text, found) {
    var match;
    PHONE_RUN.lastIndex = 0;
    while ((match = PHONE_RUN.exec(text)) !== null) {
      var groups = digitGroups(text, match.index, match.index + match[0].length);
      var a = 0;
      for (var i = 1; i <= groups.length; i++) {
        if (i < groups.length) {
          var gap = text.slice(groups[i - 1].to, groups[i].digits);
          if (gap.indexOf(",") === -1 || !/\s/.test(gap)) continue;
        }
        phonesIn(text, groups, a, i - 1, found);
        a = i;
      }
    }
  }

  // ---- Whole words ----------------------------------------------------------

  // Scripts written without spaces between words. A listed word in one of
  // them is found wherever it stands, and a listed word in any other
  // script is found right against one of these characters.
  var UNSPACED = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\u3099\u309a\u30fc]$/u;
  var WORDY = /^[\p{L}\p{N}\p{M}]$/u;

  // True when `beside`, the character next to a listed word whose own
  // edge character is `edge`, makes the two one longer word: both are
  // letters, digits or accents of scripts that put spaces between words.
  function joins(edge, beside) {
    return beside !== "" && WORDY.test(beside) && !UNSPACED.test(edge) && !UNSPACED.test(beside);
  }

  // Every piece of `text` to replace, as { from, to, kind }, in order,
  // with pieces that overlap joined into one so no part of either is
  // left behind.
  function spans(text, terms, extra) {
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
          if (!joins(after(needle, 0), before(small.text, at)) && !joins(before(needle, needle.length), after(small.text, end))) found.push({ from: small.from[at], to: small.to[end - 1], kind: "word" });
          at = small.text.indexOf(needle, at + 1);
        }
      });
    }
    (Array.isArray(extra) ? extra : []).forEach(function (span) {
      found.push(span);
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
  function maskText(value, state, extra) {
    var text = String(value === null || value === undefined ? "" : value);
    var found = spans(text, state.terms, extra);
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

  var PHONE_MARK = /^[\d \t\u00a0\u2000-\u200a\u202f\u205f\u3000()./+,\-\u2010-\u2015\u2212\u00ad\u034f\u061c\u115f\u1160\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]$/u;

  // How much work trimCut has done, for the tests: the characters it has
  // put into the compared form. Each cut text is put into it once.
  var work = { folded: 0 };

  // `text` ends where a cap cut it, so its end may be the start of
  // something that would have been replaced had it been whole. This
  // returns the text without that end: the last word, which may be
  // unfinished, then any digits and number marks left at the end, then any
  // words that begin a listed phrase, again and again until nothing of
  // the kind is left. What is taken off is not sent.
  function trimCut(value, terms) {
    var out = String(value === null || value === undefined ? "" : value);
    var list = Array.isArray(terms) ? terms : [];
    // For each listed phrase, its first words in the compared form, longest first.
    var starts = [];
    list.forEach(function (term) {
      var needle = folded(term);
      for (var k = needle.length - 1; k >= 1; k--) if (needle[k] === " ") starts.push({ head: needle.slice(0, k), edge: after(needle, 0), group: term });
    });
    var end = out.length;
    while (end > 0 && /\s/.test(out[end - 1])) end--;
    while (end > 0 && !/\s/.test(out[end - 1])) end--;
    // The text in the compared form, made once, and how far into it `end` reaches.
    var small = null;
    var reach = 0;
    for (;;) {
      while (end > 0 && /\s/.test(out[end - 1])) end--;
      var start = end;
      // Digits and the marks a number is written with.
      var run = end;
      var hasDigit = false;
      for (;;) {
        var one = before(out, run);
        if (one === "" || !PHONE_MARK.test(one)) break;
        run -= one.length;
        if (one >= "0" && one <= "9") hasDigit = true;
      }
      if (hasDigit) end = run;
      else if (starts.length > 0) {
        // Whole words that are the first words of a listed phrase.
        if (small === null) {
          small = fold(out.slice(0, end));
          reach = small.text.length;
          work.folded += end;
        }
        while (reach > 0 && small.to[reach - 1] > end) reach--;
        var done = null;
        for (var i = 0; i < starts.length; i++) {
          var head = starts[i].head;
          // Only the longest first words of each phrase that fit count.
          if (starts[i].group === done || head.length > reach || !small.text.startsWith(head, reach - head.length)) continue;
          var at = reach - head.length;
          if (joins(starts[i].edge, before(small.text, at))) continue;
          end = Math.min(end, small.from[at]);
          done = starts[i].group;
        }
      }
      if (end === start) break;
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

  // ---- A number broken across turns ------------------------------------------

  // Where the digits and number marks that end `text` begin, or its
  // length when it ends in none.
  function tailRun(text) {
    var at = text.length;
    for (;;) {
      var one = before(text, at);
      if (one === "" || !PHONE_MARK.test(one)) return at;
      at -= one.length;
    }
  }

  // A number can be broken over two lines, each of which is a turn of its
  // own, with too few digits on either to be replaced. So the digits and
  // marks that end one turn are read together with those that begin the
  // next, and with any turns between that hold nothing else, as if one
  // space stood between them. Where a number found that way lies over
  // more than one turn, each turn's piece of it is replaced. `texts` is
  // the text of each turn in the order sent. Returns, for each turn, the
  // pieces to replace as { from, to, kind }.
  function bridges(texts) {
    var extra = texts.map(function () {
      return [];
    });
    var i = 0;
    while (i < texts.length - 1) {
      var tail = tailRun(texts[i]);
      var pieces = [{ turn: i, from: tail, to: texts[i].length }];
      var j = i + 1;
      if (tail < texts[i].length) {
        for (; j < texts.length; j++) {
          PHONE_HEAD.lastIndex = 0;
          var head = PHONE_HEAD.exec(texts[j]);
          if (head === null) break;
          pieces.push({ turn: j, from: 0, to: head[0].length });
          if (head[0].length < texts[j].length) break;
        }
      }
      if (pieces.length > 1) {
        var joined = before(texts[i], tail);
        pieces.forEach(function (piece, index) {
          if (index > 0) joined += " ";
          piece.at = joined.length;
          joined += texts[piece.turn].slice(piece.from, piece.to);
        });
        var last = pieces[pieces.length - 1];
        joined += after(texts[last.turn], last.to);
        var found = [];
        phones(joined, found);
        found.forEach(function (span) {
          var over = pieces.filter(function (piece) {
            return span.from < piece.at + piece.to - piece.from && span.to > piece.at;
          });
          if (over.length < 2) return;
          over.forEach(function (piece) {
            extra[piece.turn].push({ from: piece.from + Math.max(span.from - piece.at, 0), to: piece.from + Math.min(span.to - piece.at, piece.to - piece.from), kind: "phone" });
          });
        });
      }
      i = Math.max(i + 1, j);
    }
    return extra;
  }

  // Masks everything one request would hold that came from the page: the
  // text and the speaker of each turn, the seller names and the field
  // names. `turns` is the list from Ai.turnFields and `input` is
  // { callDate, sellers, crmFields }. Returns
  //   { ok, turns, input, entries, counts } or { ok: false, message }.
  // One piece of text gets the same placeholder everywhere it appears.
  function apply(turns, input, terms) {
    var state = newState(terms);
    var given = Array.isArray(turns) ? turns : [];
    var extra = bridges(
      given.map(function (turn) {
        return String(turn.text === null || turn.text === undefined ? "" : turn.text);
      })
    );
    var outTurns = given.map(function (turn, index) {
      return { n: turn.n, speaker: maskText(turn.speaker, state), time: turn.time, text: maskText(turn.text, state, extra[index]) };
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
    work: work,
    newState: newState,
    apply: apply,
    restore: restore,
    summary: summary,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesMask = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
