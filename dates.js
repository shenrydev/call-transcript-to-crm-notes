// Finds dates in a line of a transcript and works out what day each one
// means, counted from the date of the call. Pure text in, pure data out:
// no DOM, no network and no clock. It never reads today's date: the only
// "today" it knows is the call date it is handed.
//
// All arithmetic is on plain calendar days, so time zones and clock
// changes cannot move a date.
(function (root) {
  "use strict";

  var MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  var DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  var NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

  var DAY_MS = 86400000;

  function isLeap(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  // The last day of a month. `month` counts from 1.
  function lastDay(year, month) {
    return [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }

  function isReal(year, month, day) {
    return year >= 1900 && year <= 2200 && month >= 1 && month <= 12 && day >= 1 && day <= lastDay(year, month);
  }

  // A date as a count of days, so adding days is plain addition.
  function toCount(year, month, day) {
    return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
  }

  // The count back as { year, month, day, weekday }, weekday 0 for Monday.
  function fromCount(count) {
    var date = new Date(count * DAY_MS);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: (date.getUTCDay() + 6) % 7 };
  }

  function two(number) {
    return number < 10 ? "0" + number : String(number);
  }

  function iso(year, month, day) {
    return year + "-" + two(month) + "-" + two(day);
  }

  function isoOf(count) {
    var date = fromCount(count);
    return iso(date.year, date.month, date.day);
  }

  // Reads "2026-12-15". Returns the day count, or null when the text is
  // not a real date written that way.
  function parseIso(value) {
    if (typeof value !== "string") return null;
    var parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (parts === null) return null;
    var year = Number(parts[1]);
    var month = Number(parts[2]);
    var day = Number(parts[3]);
    return isReal(year, month, day) ? toCount(year, month, day) : null;
  }

  // Adds whole months. A day that the new month does not have becomes that
  // month's last day: January 31 plus one month is the end of February.
  function addMonths(count, months) {
    var date = fromCount(count);
    var index = date.year * 12 + (date.month - 1) + months;
    var year = Math.floor(index / 12);
    var month = (index % 12) + 1;
    return toCount(year, month, Math.min(date.day, lastDay(year, month)));
  }

  function monthNumber(word) {
    var start = word.toLowerCase().replace(/\.$/, "").slice(0, 3);
    for (var i = 0; i < MONTHS.length; i++) if (MONTHS[i].slice(0, 3) === start) return i + 1;
    return 0;
  }

  function quarterEnd(year, quarter) {
    return toCount(year, quarter * 3, lastDay(year, quarter * 3));
  }

  var MONTH = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
  var YEAR = "((?:19|20)\\d{2})";
  var WEEKDAY = "(monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
  var COUNT = "(\\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a couple of)";
  var START = "(?<![\\p{L}\\p{N}])";
  var END = "(?![\\p{L}\\p{N}])";

  // Each kind of date the rules know. Fixed patterns, never built from pasted text.
  var KINDS = [
    { kind: "iso", pattern: new RegExp("(?<![\\p{L}\\p{N}-])" + YEAR + "-(\\d{2})-(\\d{2})(?![\\p{L}\\p{N}-])", "giu") },
    // "March 5,000 units" and "April 2.5 million" hold a number, not a day:
    // a day is not followed by a comma or a point and a digit, and does not follow one.
    { kind: "monthDay", pattern: new RegExp(START + MONTH + "\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s" + YEAR + ")?" + END + "(?![.,]\\d)", "giu") },
    { kind: "dayMonth", pattern: new RegExp(START + "(?<!\\d[.,])(\\d{1,2})(?:st|nd|rd|th)?\\s(?:of\\s)?" + MONTH + "(?:,?\\s" + YEAR + ")?" + END, "giu") },
    { kind: "monthYear", pattern: new RegExp(START + MONTH + ",?\\s" + YEAR + END, "giu") },
    { kind: "word", pattern: new RegExp(START + "(today|tonight|(?:the )?day after tomorrow|tomorrow|end of (?:the )?day)" + END, "giu") },
    { kind: "weekday", pattern: new RegExp(START + "(by|on|this|next|until|before|coming)\\s(?:the\\s)?(?:(next|this|coming)\\s)?" + WEEKDAY + END, "giu") },
    { kind: "nextSpan", pattern: new RegExp(START + "next\\s(week|month|quarter)" + END, "giu") },
    { kind: "endOf", pattern: new RegExp(START + "end of\\s(?:(the|this|next)\\s)?(week|month|quarter|year)" + END, "giu") },
    { kind: "inSpan", pattern: new RegExp(START + "in\\s" + COUNT + "\\s(day|week|month)s?" + END, "giu") },
    { kind: "fromNow", pattern: new RegExp(START + COUNT + "\\s(day|week|month)s?\\sfrom\\s(?:now|today)" + END, "giu") },
    { kind: "dayOfMonth", pattern: new RegExp(START + "(?:by|on|before|until)\\sthe\\s(\\d{1,2})(?:st|nd|rd|th)" + END, "giu") },
    { kind: "quarter", pattern: new RegExp(START + "Q([1-4])(?:\\s(?:of\\s)?" + YEAR + ")?" + END, "gu") },
  ];

  // "end of day" on its own means the day of the call. With a day beside
  // it, as in "end of day Friday" or "tomorrow, by end of day", it means
  // that day, so the two are read as one date.
  var END_OF_DAY = /^end of (?:the )?day$/i;
  var DAY_AFTER = new RegExp("^,?\\s(?:on\\s)?(?:(next|this|coming)\\s)?" + WEEKDAY + END, "iu");
  var GAP_AFTER = /^,?\s$/;
  var GAP_BEFORE = /^,?\s(?:(?:by|at|before)\s)?(?:the\s)?$/i;
  // The kinds that name one day.
  var ONE_DAY = ["iso", "monthDay", "dayMonth", "word", "weekday", "dayOfMonth"];

  function isOneDay(item) {
    return ONE_DAY.indexOf(item.kind) !== -1 && !END_OF_DAY.test(item.text);
  }

  // Joins each "end of day" to the day said right after it or right
  // before it. `kept` is in the order of the line and nothing in it overlaps.
  function joinEndOfDay(text, kept) {
    for (var i = 0; i < kept.length; i++) {
      var item = kept[i];
      if (item.kind !== "word" || !END_OF_DAY.test(item.text)) continue;
      var end = item.index + item.text.length;
      var next = i + 1 < kept.length ? kept[i + 1] : null;
      var before = i > 0 ? kept[i - 1] : null;
      var bare = DAY_AFTER.exec(text.slice(end, end + 40));
      if (bare !== null) {
        // "end of day Friday", "end of day on Friday", "end of day next Friday".
        var stop = end + bare[0].length;
        if (next !== null && next.index < stop) kept.splice(i + 1, 1);
        kept[i] = { text: text.slice(item.index, stop), index: item.index, kind: "weekday", parts: ["", bare[1], bare[2]] };
      } else if (next !== null && isOneDay(next) && GAP_AFTER.test(text.slice(end, next.index))) {
        // "end of day tomorrow", "end of day March 3".
        kept.splice(i, 2, { text: text.slice(item.index, next.index + next.text.length), index: item.index, kind: next.kind, parts: next.parts });
      } else if (before !== null && isOneDay(before) && GAP_BEFORE.test(text.slice(before.index + before.text.length, item.index))) {
        // "by Friday end of day", "tomorrow, by end of day".
        kept.splice(i - 1, 2, { text: text.slice(before.index, end), index: before.index, kind: before.kind, parts: before.parts });
        i--;
      }
    }
    return kept;
  }

  // Every date in a line, in the order it appears. Where two readings
  // overlap, the longer one wins, so "the 15th of January" is one date.
  // Each is { text, index, kind, parts } and nothing has been worked out yet.
  function find(value) {
    var text = String(value === null || value === undefined ? "" : value);
    var all = [];
    KINDS.forEach(function (entry) {
      entry.pattern.lastIndex = 0;
      var match;
      while ((match = entry.pattern.exec(text)) !== null && all.length < 200) {
        // "may" with a small letter is nearly always the verb, not the month.
        if ((entry.kind === "monthDay" || entry.kind === "monthYear") && match[1] === "may") continue;
        if (entry.kind === "dayMonth" && match[2] === "may") continue;
        all.push({ text: match[0], index: match.index, kind: entry.kind, parts: match.slice(1) });
      }
    });
    all.sort(function (a, b) {
      return b.text.length - a.text.length || a.index - b.index;
    });
    var kept = [];
    all.forEach(function (item) {
      var clash = kept.some(function (other) {
        return item.index < other.index + other.text.length && other.index < item.index + item.text.length;
      });
      if (!clash) kept.push(item);
    });
    kept.sort(function (a, b) {
      return a.index - b.index;
    });
    return joinEndOfDay(text, kept);
  }

  function countOf(word) {
    var text = word.toLowerCase();
    if (text === "a couple of") return 2;
    if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, text)) return NUMBER_WORDS[text];
    return Number(text);
  }

  // The first day with this month and day on or after `from`.
  function nextMonthDay(from, month, day) {
    var year = fromCount(from).year;
    for (var i = 0; i < 9; i++) {
      if (isReal(year + i, month, day) && toCount(year + i, month, day) >= from) return toCount(year + i, month, day);
    }
    return null;
  }

  // The first day with this day of the month on or after `from`.
  function nextDayOfMonth(from, day) {
    var start = fromCount(from);
    for (var i = 0; i < 14; i++) {
      var index = start.year * 12 + (start.month - 1) + i;
      var year = Math.floor(index / 12);
      var month = (index % 12) + 1;
      if (day <= lastDay(year, month) && toCount(year, month, day) >= from) return toCount(year, month, day);
    }
    return null;
  }

  function exact(count) {
    return count === null ? unknown() : { iso: isoOf(count), label: isoOf(count), relative: false };
  }

  function unknown() {
    return { iso: "", label: "", relative: true };
  }

  // Works out one found date. `call` is the day count of the call date, or
  // null when none is set. Returns { iso, label, relative }:
  //   iso       "YYYY-MM-DD" when it is one exact day, otherwise ""
  //   label     words to show, such as "2026-12-18" or "week starting 2026-12-21"; "" when it cannot be worked out
  //   relative  true when the answer depends on the call date
  function resolve(found, call) {
    var parts = found.parts;
    var out;
    var has = typeof call === "number";
    var today = has ? fromCount(call) : null;
    if (found.kind === "iso") {
      var y = Number(parts[0]);
      var m = Number(parts[1]);
      var d = Number(parts[2]);
      return isReal(y, m, d) ? exact(toCount(y, m, d)) : { iso: "", label: "", relative: false };
    }
    if (found.kind === "monthDay" || found.kind === "dayMonth") {
      var month = monthNumber(found.kind === "monthDay" ? parts[0] : parts[1]);
      var day = Number(found.kind === "monthDay" ? parts[1] : parts[0]);
      if (parts[2] !== undefined) return isReal(Number(parts[2]), month, day) ? exact(toCount(Number(parts[2]), month, day)) : { iso: "", label: "", relative: false };
      if (!has || day < 1 || day > 31) return unknown();
      out = exact(nextMonthDay(call, month, day));
      out.relative = true;
      return out;
    }
    if (found.kind === "monthYear") return { iso: "", label: "month of " + parts[1] + "-" + two(monthNumber(parts[0])), relative: false };
    if (found.kind === "quarter") {
      var quarter = Number(parts[0]);
      if (parts[1] !== undefined) return { iso: "", label: "quarter ending " + isoOf(quarterEnd(Number(parts[1]), quarter)), relative: false };
      if (!has) return unknown();
      var end = quarterEnd(today.year, quarter);
      if (end < call) end = quarterEnd(today.year + 1, quarter);
      return { iso: "", label: "quarter ending " + isoOf(end), relative: true };
    }
    // Everything below is counted from the call date.
    if (!has) return unknown();
    var count = null;
    var label = "";
    var monday = call - today.weekday;
    if (found.kind === "word") {
      // "end of day" with no day beside it is the day of the call.
      count = /day after tomorrow/i.test(parts[0]) ? call + 2 : /tomorrow/i.test(parts[0]) ? call + 1 : call;
    } else if (found.kind === "weekday") {
      var target = DAYS.indexOf(parts[2].toLowerCase());
      var following = /^next$/i.test(parts[0]) || /^next$/i.test(parts[1] || "");
      // "next Friday" is the Friday of the week after the call's week.
      // Any other weekday is the first one after the call date.
      if (following) count = monday + 7 + target;
      else count = call + (((target - today.weekday + 6) % 7) + 1);
    } else if (found.kind === "nextSpan") {
      var span = parts[0].toLowerCase();
      if (span === "week") label = "week starting " + isoOf(monday + 7);
      else if (span === "month") label = "month of " + isoOf(addMonths(toCount(today.year, today.month, 1), 1)).slice(0, 7);
      else {
        var later = addMonths(toCount(today.year, today.month, 1), 3);
        label = "quarter ending " + isoOf(quarterEnd(fromCount(later).year, Math.ceil(fromCount(later).month / 3)));
      }
    } else if (found.kind === "endOf") {
      var next = /^next$/i.test(parts[0] || "");
      var unit = parts[1].toLowerCase();
      if (unit === "week") {
        // The Friday of the week. On a weekend, the Friday that follows.
        count = monday + 4 + (next ? 7 : 0);
        if (count < call) count += 7;
      } else if (unit === "month") {
        var first = addMonths(toCount(today.year, today.month, 1), next ? 1 : 0);
        count = toCount(fromCount(first).year, fromCount(first).month, lastDay(fromCount(first).year, fromCount(first).month));
      } else if (unit === "quarter") {
        var base = addMonths(toCount(today.year, today.month, 1), next ? 3 : 0);
        count = quarterEnd(fromCount(base).year, Math.ceil(fromCount(base).month / 3));
      } else count = toCount(today.year + (next ? 1 : 0), 12, 31);
    } else if (found.kind === "inSpan" || found.kind === "fromNow") {
      var amount = countOf(parts[0]);
      var kind = parts[1].toLowerCase();
      if (!isFinite(amount) || amount < 0 || amount > 400) return unknown();
      count = kind === "day" ? call + amount : kind === "week" ? call + 7 * amount : addMonths(call, amount);
    } else if (found.kind === "dayOfMonth") {
      var wanted = Number(parts[0]);
      if (wanted < 1 || wanted > 31) return unknown();
      count = nextDayOfMonth(call, wanted);
    }
    if (label !== "") return { iso: "", label: label, relative: true };
    out = exact(count);
    out.relative = true;
    return out;
  }

  // Every date in a line with what it works out to:
  // a list of { text, index, kind, iso, label, relative }.
  function findResolved(value, call) {
    return find(value).map(function (found) {
      var worked = resolve(found, call);
      return { text: found.text, index: found.index, kind: found.kind, iso: worked.iso, label: worked.label, relative: worked.relative };
    });
  }

  var api = {
    MONTHS: MONTHS,
    DAYS: DAYS,
    isLeap: isLeap,
    lastDay: lastDay,
    parseIso: parseIso,
    iso: iso,
    isoOf: isoOf,
    toCount: toCount,
    fromCount: fromCount,
    addMonths: addMonths,
    find: find,
    resolve: resolve,
    findResolved: findResolved,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesDates = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
