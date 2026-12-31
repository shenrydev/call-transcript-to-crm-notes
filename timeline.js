// The saved notes file, and the deal timeline built from several of them.
// Pure data in, pure data out: no DOM and no network. This file is never
// given an API key, and no model takes part in anything here.
//
// A saved notes file holds what the rules found in one call: the call
// name, the call date, the next steps, the objections and the open
// questions, each quoted as said, and a list of the distinct words of the
// call. The word list is how a later call is checked for a mention of an
// earlier next step without keeping the transcript.
//
// A file that is loaded is untrusted. It is read as JSON, every part is
// checked against a fixed shape and fixed lengths, and a file with
// anything else in it is refused whole. Nothing in it is ever run, turned
// into an address or placed on the page as anything but plain text.
(function (root) {
  "use strict";

  var FORMAT = "call-transcript-to-crm-notes saved notes";
  var VERSION = 1;
  var FILE_NAME = "call-transcript-to-crm-notes-saved.json";
  var TITLE = "Deal timeline across calls";

  var LIMITS = {
    // The most files in one timeline, and the longest file that is read.
    calls: 20,
    chars: 300000,
    steps: 40,
    objections: 30,
    questions: 20,
    words: 4000,
    word: 30,
    title: 80,
    quote: 300,
    name: 60,
    time: 12,
    said: 60,
    reason: 120,
    // The fewest characters in a word that is looked for.
    shortest: 4,
    shown: 4,
  };

  var MESSAGES = {
    large: "The file is too large to be a saved notes file, so it was not read.",
    json: "The file is not a saved notes file from this tool.",
    version: "The file was saved by a newer version of this tool, so it was not used.",
    shape: "The file has a part that is not accepted, so none of it was used.",
    date: "Set the date of the call first. A saved notes file needs it to be put in order.",
    empty: "There is no transcript yet, so there is nothing to save.",
  };

  var NOTE =
    "Built by fixed rules from the saved notes files you loaded, in order of call date. Every line is a quote the rules found in one call. No model was used and nothing was sent anywhere. " +
    "Whether a next step was mentioned again is a simple word check, not a reading of the calls: a next step counts as mentioned when a later call holds two of its key words, or its only one. " +
    "It can miss a step that was talked about in other words, and it can count a step as mentioned when the words came up for another reason.";

  // Words too common to say anything about what a next step is about.
  var STOP = (
    "that this with have will from they them then than your yours about would could should there their what when where which while been were also just into over some more most much many very well " +
    "next last week month year today tomorrow monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december " +
    "send sent back call make made sure need want know think going here good great thank thanks okay still does doing done once both each every other another like look looking take took give gave " +
    "come came time really maybe around before after until since because please hello right thing something anything email soon team check happy find found tell told talk said says " +
    "having only even these those ours mine able shall might must cannot again already always never"
  ).split(" ");

  var CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/;

  function own(object, name) {
    return Object.prototype.hasOwnProperty.call(object, name);
  }

  function isPlain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // One line of plain text, cut at a limit on a whole character.
  function flat(value, limit) {
    var text = String(value === null || value === undefined ? "" : value)
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length <= limit) return text;
    var kept = text.slice(0, limit);
    var last = kept.charCodeAt(kept.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) kept = kept.slice(0, -1);
    return kept.trim();
  }

  // True for a real day written as YYYY-MM-DD.
  function isDate(value) {
    if (typeof value !== "string") return false;
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match === null) return false;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return false;
    var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    var days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day <= days[month - 1];
  }

  // The distinct key words of a text, in the order they first appear: runs
  // of letters and digits, in small letters, four characters or longer,
  // with a letter in them, a final "s" dropped, and common words left out.
  function keyWords(text, most) {
    var out = [];
    var seen = {};
    var runs = String(text === null || text === undefined ? "" : text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
    for (var i = 0; i < runs.length && out.length < most; i++) {
      var word = runs[i];
      if (word.length > LIMITS.shortest && word.charAt(word.length - 1) === "s" && word.charAt(word.length - 2) !== "s") word = word.slice(0, -1);
      if (word.length < LIMITS.shortest || word.length > LIMITS.word || !/\p{L}/u.test(word)) continue;
      if (STOP.indexOf(word) !== -1 || own(seen, "w:" + word)) continue;
      seen["w:" + word] = true;
      out.push(word);
    }
    return out;
  }

  // ---- Saving -------------------------------------------------------------

  // The record of one call, ready to save. `context` is { title, callDate },
  // `extraction` is what extract.js returned and `turns` the turns it read.
  // Returns { ok, record } or { ok: false, message }.
  function record(context, extraction, turns) {
    var list = Array.isArray(turns) ? turns : [];
    if (list.length === 0) return { ok: false, message: MESSAGES.empty };
    var callDate = String((context && context.callDate) || "");
    if (!isDate(callDate)) return { ok: false, message: MESSAGES.date };
    var found = isPlain(extraction) ? extraction : {};
    function each(name, most, shape) {
      return (Array.isArray(found[name]) ? found[name] : []).slice(0, most).map(shape).filter(function (entry) {
        return entry.quote !== "";
      });
    }
    var text = list
      .map(function (turn) {
        return String((turn && turn.text) || "");
      })
      .join(" ");
    return {
      ok: true,
      record: {
        format: FORMAT,
        version: VERSION,
        title: flat(context && context.title, LIMITS.title),
        callDate: callDate,
        steps: each("steps", LIMITS.steps, function (step) {
          return {
            quote: flat(step.quote, LIMITS.quote),
            owner: flat(step.owner, LIMITS.name),
            due: isDate(step.dueIso) ? step.dueIso : "",
            said: flat(step.dueText, LIMITS.said),
            time: flat(step.time, LIMITS.time),
          };
        }),
        objections: each("objections", LIMITS.objections, function (item) {
          return { quote: flat(item.quote, LIMITS.quote), speaker: flat(item.speaker, LIMITS.name), time: flat(item.time, LIMITS.time) };
        }),
        questions: each("questions", LIMITS.questions, function (item) {
          return { quote: flat(item.quote, LIMITS.quote), speaker: flat(item.speaker, LIMITS.name), time: flat(item.time, LIMITS.time), reason: flat(item.reason, LIMITS.reason) };
        }),
        words: keyWords(text, LIMITS.words).sort(),
      },
    };
  }

  // The text of a saved notes file.
  function serialize(saved) {
    return JSON.stringify(saved, null, 1) + "\n";
  }

  // ---- Loading ------------------------------------------------------------

  function sameKeys(value, names) {
    var keys = Object.keys(value).sort();
    var wanted = names.slice().sort();
    if (keys.length !== wanted.length) return false;
    for (var i = 0; i < keys.length; i++) if (keys[i] !== wanted[i]) return false;
    return true;
  }

  // A text of a file, as it must stand: text, within its length, one line,
  // with nothing invisible in it and no space at either end.
  function goodText(value, limit, mayBeEmpty) {
    if (typeof value !== "string" || value.length > limit || CONTROL.test(value)) return false;
    if (value !== value.trim() || /\s{2,}/.test(value)) return false;
    return mayBeEmpty || value !== "";
  }

  // A list of objects, each with exactly the named texts. `names` maps
  // each name to [limit, mayBeEmpty]. Returns a clean copy or null.
  function goodList(value, most, names, extra) {
    if (!Array.isArray(value) || value.length > most) return null;
    var keys = Object.keys(names);
    var out = [];
    for (var i = 0; i < value.length; i++) {
      var item = value[i];
      if (!isPlain(item) || !sameKeys(item, keys)) return null;
      var kept = {};
      for (var k = 0; k < keys.length; k++) {
        if (!goodText(item[keys[k]], names[keys[k]][0], names[keys[k]][1])) return null;
        kept[keys[k]] = item[keys[k]];
      }
      if (extra && !extra(kept)) return null;
      out.push(kept);
    }
    return out;
  }

  // Reads the text of a saved notes file. Returns { ok, record } with a
  // clean copy, or { ok: false, message } with fixed words. Nothing from
  // the file is ever put into a message.
  function read(text) {
    if (typeof text !== "string" || text.length > LIMITS.chars) return { ok: false, message: MESSAGES.large };
    var value;
    try {
      value = JSON.parse(text);
    } catch (error) {
      return { ok: false, message: MESSAGES.json };
    }
    if (!isPlain(value) || !own(value, "format") || value.format !== FORMAT) return { ok: false, message: MESSAGES.json };
    if (typeof value.version === "number" && value.version > VERSION && Math.floor(value.version) === value.version) return { ok: false, message: MESSAGES.version };
    var bad = { ok: false, message: MESSAGES.shape };
    if (value.version !== VERSION) return bad;
    if (!sameKeys(value, ["format", "version", "title", "callDate", "steps", "objections", "questions", "words"])) return bad;
    if (!goodText(value.title, LIMITS.title, true) || !isDate(value.callDate)) return bad;
    var steps = goodList(
      value.steps,
      LIMITS.steps,
      { quote: [LIMITS.quote, false], owner: [LIMITS.name, true], due: [10, true], said: [LIMITS.said, true], time: [LIMITS.time, true] },
      function (step) {
        return step.due === "" || isDate(step.due);
      }
    );
    var objections = goodList(value.objections, LIMITS.objections, { quote: [LIMITS.quote, false], speaker: [LIMITS.name, true], time: [LIMITS.time, true] });
    var questions = goodList(value.questions, LIMITS.questions, { quote: [LIMITS.quote, false], speaker: [LIMITS.name, true], time: [LIMITS.time, true], reason: [LIMITS.reason, true] });
    if (steps === null || objections === null || questions === null) return bad;
    if (!Array.isArray(value.words) || value.words.length > LIMITS.words) return bad;
    var words = [];
    for (var i = 0; i < value.words.length; i++) {
      var word = value.words[i];
      if (typeof word !== "string" || word.length < LIMITS.shortest || word.length > LIMITS.word || !/^[\p{L}\p{N}]+$/u.test(word) || word !== word.toLowerCase()) return bad;
      words.push(word);
    }
    return {
      ok: true,
      record: { format: FORMAT, version: VERSION, title: value.title, callDate: value.callDate, steps: steps, objections: objections, questions: questions, words: words },
    };
  }

  // ---- The timeline -------------------------------------------------------

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many);
  }

  function where(name, time) {
    return (name !== "" ? name : "Unknown speaker") + (time !== "" ? ", " + time : "");
  }

  function dueWords(step) {
    if (step.due !== "") return "Due: " + step.due + (step.said !== "" ? ', said as "' + step.said + '".' : ".");
    return step.said !== "" ? 'Due: said as "' + step.said + '". The day was not worked out.' : "Due: not stated in this line.";
  }

  // Puts saved records in order of call date and checks each next step
  // against every later call. `records` are clean copies from read() or
  // record(). Records that are the same file twice are used once.
  // A step's status is one of:
  //   "missing"    no later call holds enough of its key words
  //   "mentioned"  a later call does, and `status` names the first one
  //   "last"       no later call is loaded
  //   "unchecked"  the line has no key word to look for
  function build(records) {
    var kept = [];
    var seen = [];
    var repeats = 0;
    (Array.isArray(records) ? records : []).forEach(function (saved, index) {
      if (!isPlain(saved) || kept.length >= LIMITS.calls) return;
      var id = serialize(saved);
      if (seen.indexOf(id) !== -1) {
        repeats++;
        return;
      }
      seen.push(id);
      kept.push({ saved: saved, at: index });
    });
    // Same day: the order the files were loaded in.
    kept.sort(function (a, b) {
      return a.saved.callDate < b.saved.callDate ? -1 : a.saved.callDate > b.saved.callDate ? 1 : a.at - b.at;
    });
    var counts = { calls: kept.length, steps: 0, missing: 0, mentioned: 0, objections: 0, questions: 0, repeats: repeats };
    var calls = kept.map(function (entry, position) {
      var saved = entry.saved;
      var later = kept.slice(position + 1);
      var steps = saved.steps.map(function (step) {
        var keys = keyWords(step.quote, 60);
        var state = "last";
        var status = "No later call is loaded, so this is not checked.";
        if (later.length > 0 && keys.length === 0) {
          state = "unchecked";
          status = "This line has no key word to look for, so it is not checked.";
        } else if (later.length > 0) {
          state = "missing";
          status = "Not mentioned in " + (later.length === 1 ? "the later call" : "any of the " + later.length + " later calls") + ". Looked for: " + keys.slice(0, LIMITS.shown).join(", ") + ".";
          var need = Math.min(2, keys.length);
          for (var j = 0; j < later.length && state === "missing"; j++) {
            var words = later[j].saved.words;
            var shared = keys.filter(function (word) {
              return words.indexOf(word) !== -1;
            });
            if (shared.length >= need) {
              state = "mentioned";
              status = "Mentioned again in the call of " + later[j].saved.callDate + ", which holds: " + shared.slice(0, LIMITS.shown).join(", ") + ".";
            }
          }
        }
        counts.steps++;
        if (state === "missing") counts.missing++;
        if (state === "mentioned") counts.mentioned++;
        return {
          quote: step.quote,
          owner: step.owner !== "" ? step.owner : "Unknown speaker",
          due: step.due,
          said: step.said,
          time: step.time,
          where: where(step.owner, step.time),
          detail: "Owner: " + (step.owner !== "" ? step.owner : "Unknown speaker") + ". " + dueWords(step),
          state: state,
          status: status,
        };
      });
      counts.objections += saved.objections.length;
      counts.questions += saved.questions.length;
      return {
        callDate: saved.callDate,
        title: saved.title,
        heading: saved.callDate + (saved.title !== "" ? ": " + saved.title : ""),
        steps: steps,
        objections: saved.objections.map(function (item) {
          return { quote: item.quote, where: where(item.speaker, item.time) };
        }),
        questions: saved.questions.map(function (item) {
          return { quote: item.quote, where: where(item.speaker, item.time), reason: item.reason };
        }),
      };
    });
    var summary =
      plural(counts.calls, "call", "calls") +
      (counts.calls > 0 ? ", from " + calls[0].callDate + (counts.calls > 1 ? " to " + calls[calls.length - 1].callDate : "") : "") +
      ". " +
      plural(counts.steps, "next step", "next steps") +
      ", " +
      plural(counts.objections, "objection", "objections") +
      " and " +
      plural(counts.questions, "open question", "open questions") +
      ". " +
      (counts.calls < 2
        ? "Load a later call to check whether a next step was mentioned again."
        : plural(counts.missing, "next step from an earlier call is", "next steps from an earlier call are") + " not mentioned in a later call, and " + counts.mentioned + (counts.mentioned === 1 ? " is" : " are") + " mentioned again.");
    return { title: TITLE, note: NOTE, empty: kept.length === 0, calls: calls, counts: counts, summary: summary };
  }

  // The timeline as Markdown. `esc` is the escape function from report.js,
  // handed in so this file loads nothing itself. Every value goes through it.
  function markdown(timeline, esc) {
    var lines = ["# " + TITLE, ""];
    if (!timeline || timeline.empty) {
      lines.push("No saved notes file is loaded.", "");
      return lines.join("\n");
    }
    lines.push("_" + esc(timeline.note, 900) + "_", "", esc(timeline.summary, 400), "");
    timeline.calls.forEach(function (call) {
      lines.push("## " + esc(call.heading, 120), "");
      lines.push("**Next steps**", "");
      if (call.steps.length === 0) lines.push("Nothing found.");
      call.steps.forEach(function (step) {
        lines.push('- "' + esc(step.quote, 400) + '" (' + esc(step.where, 120) + ")");
        lines.push("  - " + esc(step.detail, 300));
        lines.push("  - " + (step.state === "missing" ? "**" + esc(step.status, 300) + "**" : esc(step.status, 300)));
      });
      lines.push("", "**Objections and concerns**", "");
      if (call.objections.length === 0) lines.push("Nothing found.");
      call.objections.forEach(function (item) {
        lines.push('- "' + esc(item.quote, 400) + '" (' + esc(item.where, 120) + ")");
      });
      lines.push("", "**Open questions**", "");
      if (call.questions.length === 0) lines.push("Nothing found.");
      call.questions.forEach(function (item) {
        lines.push('- "' + esc(item.quote, 400) + '" (' + esc(item.where, 120) + ")" + (item.reason !== "" ? " " + esc(item.reason, 200) : ""));
      });
      lines.push("");
    });
    lines.push("---", "", "Built only from saved notes files. Nothing was fetched or looked up, and no model was used.", "");
    return lines.join("\n");
  }

  var api = {
    FORMAT: FORMAT,
    VERSION: VERSION,
    FILE_NAME: FILE_NAME,
    TITLE: TITLE,
    LIMITS: LIMITS,
    MESSAGES: MESSAGES,
    NOTE: NOTE,
    STOP: STOP,
    isDate: isDate,
    keyWords: keyWords,
    record: record,
    serialize: serialize,
    read: read,
    build: build,
    markdown: markdown,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesTimeline = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
