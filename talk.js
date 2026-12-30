// Counts how the talking on a call was split between the speakers: each
// speaker's turns, words, share of the words, longest turn and, when the
// transcript has timestamps, share of the time. Pure data in, pure data
// out: no DOM and no network.
//
// It is a count by fixed rules. No model is used, and nothing here says
// what share is good or bad.
(function (root) {
  "use strict";

  var TITLE = "Talk time by speaker";
  var UNKNOWN = "Unknown speaker";
  var OTHERS = "Other speakers";

  var LIMITS = {
    // Speakers listed by name. Any more are counted together in one row.
    speakers: 12,
    // The most turns that are counted.
    turns: 2000,
  };

  var WORDS_NOTE =
    "Counted by fixed rules from the transcript as it was read. A word is a run of characters between spaces that holds a letter or a digit. " +
    "Each share is rounded to one decimal place, so the shares may not add up to exactly 100%. " +
    "These are counts, not a judgement: nothing here says what share is good.";
  var NO_NAMES = "The transcript has no speaker names, so the talking cannot be split by speaker.";
  var TIME_METHOD =
    "Share of time is worked out from the timestamps: each turn runs from its own start to the start of the next turn, so a pause counts toward the turn before it. " +
    "The last turn has no end time, so it is left out of the time shares.";
  var NO_TIME = {
    none: "Share of time is not shown, because the transcript has no timestamps.",
    some: "Share of time is not shown, because some turns have no timestamp.",
    one: "Share of time is not shown, because it takes at least two turns with timestamps.",
    order: "Share of time is not shown, because the timestamps do not run in order.",
    flat: "Share of time is not shown, because every timestamp is the same.",
  };

  var HAS_WORD = /[\p{L}\p{N}]/u;

  // How many words a piece of text holds.
  function countWords(value) {
    var parts = String(value === null || value === undefined ? "" : value).split(/\s+/);
    var count = 0;
    for (var i = 0; i < parts.length; i++) if (HAS_WORD.test(parts[i])) count++;
    return count;
  }

  // A timestamp as it is shown by transcript.js, read into numbers:
  // "12:34", "01:12:34" or "10:02 AM". Returns null when it is not one.
  function readTime(value) {
    var parts = /^(\d{1,3}):(\d{2})(?::(\d{2}))?(?: (AM|PM))?$/.exec(String(value === null || value === undefined ? "" : value));
    if (parts === null) return null;
    return { first: Number(parts[1]), second: Number(parts[2]), third: parts[3] === undefined ? null : Number(parts[3]), half: parts[4] || "" };
  }

  // The seconds a timestamp stands for. A time with AM or PM is a clock
  // time. A time in two parts is minutes and seconds, unless the
  // transcript uses AM and PM, where it is hours and minutes. Shares come
  // out the same either way, as long as every time is read the same way.
  function toSeconds(time, clock) {
    var first = time.first;
    if (time.half !== "") first = (first % 12) + (time.half === "PM" ? 12 : 0);
    if (time.third !== null) return first * 3600 + time.second * 60 + time.third;
    return clock ? first * 3600 + time.second * 60 : first * 60 + time.second;
  }

  // A share as words: "41.2%".
  function share(part, whole) {
    if (!(whole > 0)) return "";
    return (Math.round((part / whole) * 1000) / 10).toFixed(1) + "%";
  }

  // The start of every turn in seconds, or the reason there is none.
  function readStarts(turns) {
    var times = turns.map(function (turn) {
      return readTime(turn.time);
    });
    var known = times.filter(function (time) {
      return time !== null;
    });
    if (known.length === 0) return { ok: false, reason: NO_TIME.none };
    if (known.length < times.length) return { ok: false, reason: NO_TIME.some };
    if (times.length < 2) return { ok: false, reason: NO_TIME.one };
    var clock = known.some(function (time) {
      return time.half !== "";
    });
    var starts = times.map(function (time) {
      return toSeconds(time, clock);
    });
    for (var i = 1; i < starts.length; i++) if (starts[i] < starts[i - 1]) return { ok: false, reason: NO_TIME.order };
    if (starts[starts.length - 1] === starts[0]) return { ok: false, reason: NO_TIME.flat };
    return { ok: true, starts: starts };
  }

  // Measures a list of turns, each { n, speaker, time, text }. Returns
  //   { title, empty, named, timed, note, timeNote, totalTurns, totalWords, rows }
  // where a row is
  //   { speaker, turns, words, wordShare, timeShare, longestWords, longestWhere }
  // named     false when no turn has a speaker name: there are no rows then
  // timed     true when the time shares could be worked out
  // timeShare "" when timed is false
  function measure(list) {
    var turns = (Array.isArray(list) ? list : [])
      .filter(function (turn) {
        return turn !== null && typeof turn === "object";
      })
      .slice(0, LIMITS.turns)
      .map(function (turn, index) {
        return {
          n: typeof turn.n === "number" ? turn.n : index + 1,
          speaker: typeof turn.speaker === "string" ? turn.speaker : "",
          time: typeof turn.time === "string" ? turn.time : "",
          text: typeof turn.text === "string" ? turn.text : "",
        };
      });
    var out = { title: TITLE, empty: turns.length === 0, named: false, timed: false, note: WORDS_NOTE, timeNote: "", totalTurns: turns.length, totalWords: 0, rows: [] };
    out.named = turns.some(function (turn) {
      return turn.speaker !== "";
    });
    if (out.empty) return out;
    if (!out.named) {
      out.note = NO_NAMES;
      turns.forEach(function (turn) {
        out.totalWords += countWords(turn.text);
      });
      return out;
    }

    var read = readStarts(turns);
    out.timed = read.ok;
    out.timeNote = read.ok ? TIME_METHOD : read.reason;
    var span = read.ok ? read.starts[read.starts.length - 1] - read.starts[0] : 0;

    // One row for each speaker, in the order they first speak. A turn with
    // no name goes to its own row, and speakers past the cap share one.
    var rows = [];
    var places = {};
    var unknown = null;
    var others = null;
    function blank(name) {
      return { speaker: name, turns: 0, words: 0, seconds: 0, longestWords: 0, longestWhere: "" };
    }
    function rowFor(turn) {
      if (turn.speaker === "") return unknown || (unknown = blank(UNKNOWN));
      var id = "name:" + turn.speaker.toLowerCase();
      if (places[id] !== undefined) return rows[places[id]];
      if (rows.length >= LIMITS.speakers) return others || (others = blank(OTHERS));
      places[id] = rows.length;
      rows.push(blank(turn.speaker));
      return rows[places[id]];
    }
    turns.forEach(function (turn, index) {
      var row = rowFor(turn);
      var words = countWords(turn.text);
      row.turns++;
      row.words += words;
      out.totalWords += words;
      if (read.ok && index + 1 < turns.length) row.seconds += read.starts[index + 1] - read.starts[index];
      if (row.turns === 1 || words > row.longestWords) {
        row.longestWords = words;
        row.longestWhere = turn.time !== "" ? turn.time : "turn " + turn.n;
      }
    });
    if (others !== null) rows.push(others);
    if (unknown !== null) rows.push(unknown);
    out.rows = rows.map(function (row) {
      return {
        speaker: row.speaker,
        turns: row.turns,
        words: row.words,
        wordShare: share(row.words, out.totalWords),
        timeShare: read.ok ? share(row.seconds, span) : "",
        longestWords: row.longestWords,
        longestWhere: row.longestWhere,
      };
    });
    return out;
  }

  var api = {
    TITLE: TITLE,
    UNKNOWN: UNKNOWN,
    OTHERS: OTHERS,
    LIMITS: LIMITS,
    WORDS_NOTE: WORDS_NOTE,
    NO_NAMES: NO_NAMES,
    TIME_METHOD: TIME_METHOD,
    NO_TIME: NO_TIME,
    countWords: countWords,
    readTime: readTime,
    measure: measure,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesTalk = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
