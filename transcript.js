// Reads a pasted call transcript into speaker turns. Pure text in, pure
// data out: no DOM and no network.
//
// It knows five shapes:
//   1. WebVTT cue files          "00:00:05.000 --> 00:00:09.000" with "<v Name>" or "Name: text"
//   2. SRT cue files             "00:00:05,000 --> 00:00:09,000" with "Name: text"
//   3. lines with a timestamp    "[00:12:34] Name: text", "Name (12:34): text", or "Name  12:34" above the text,
//                                with an optional AM or PM after the time
//   4. "Name: text" lines
//   5. plain text, where each line is one turn and no speaker is known
//
// A turn's text is the pasted words as they stand, with line breaks turned
// into spaces. Nothing is reworded, so a quote can be checked against it.
(function (root) {
  "use strict";

  var LIMITS = {
    // The longest transcript that is read, and the most turns kept.
    chars: 200000,
    turns: 2000,
    // The longest speaker name, and how many speakers are listed.
    speaker: 60,
    speakers: 12,
    // Cues from one speaker are joined into one turn up to this length.
    mergeChars: 1000,
  };

  var UNKNOWN = "Unknown speaker";

  var FORMATS = {
    vtt: "WebVTT cues",
    srt: "SRT cues",
    timestamped: "lines with a timestamp and a speaker",
    speaker: '"Speaker: text" lines',
    plain: "plain text with no speaker names, one turn for each line",
    empty: "nothing to read",
  };

  // One line of text: control characters and invisible direction marks
  // become spaces, runs of space collapse, and the ends are trimmed.
  function tidy(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Pasted text with its line breaks kept: characters with no width are
  // taken out, other control characters and invisible direction marks
  // become spaces, and the text is cut at the cap.
  function cleanText(value) {
    var text = String(value === null || value === undefined ? "" : value)
      .replace(/\r\n?/g, "\n")
      .replace(/[\u2028\u2029\u0085]/g, "\n")
      // Characters with no width at all, such as a zero-width space or a
      // word joiner, are taken out, so a word split by one is read as the
      // word it looks like.
      .replace(/[\u200b-\u200d\u2060\ufeff]/g, "")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ");
    if (text.length > LIMITS.chars) {
      text = text.slice(0, LIMITS.chars);
      var last = text.charCodeAt(text.length - 1);
      if (last >= 0xd800 && last <= 0xdbff) text = text.slice(0, -1);
    }
    return text;
  }

  // A clock time as it is shown: "12:34" or "01:12:34". Parts of a second are dropped.
  function showTime(hours, minutes, seconds) {
    var two = function (part) {
      return part.length < 2 ? "0" + part : part;
    };
    if (seconds === undefined || seconds === "") return two(hours) + ":" + two(minutes);
    return two(hours) + ":" + two(minutes) + ":" + two(seconds);
  }

  // `half` is the "AM" or "PM" written after a twelve-hour time, if any.
  // It is kept with the time, in capitals: "10:02 AM".
  function cleanTime(text, half) {
    var parts = /^(\d{1,3}):(\d{2})(?::(\d{2}))?/.exec(text);
    if (!parts) return "";
    var mark = half ? half.replace(/\./g, "").toUpperCase() : "";
    return showTime(parts[1], parts[2], parts[3]) + (mark !== "" ? " " + mark : "");
  }

  // A speaker name: one to four words, each starting with a capital letter
  // or made of digits, with an optional short note in round brackets, such
  // as "Dana Whitlock", "Speaker 2" or "Dana (Seller)". A line that starts
  // with a lower case word before its colon is not read as a speaker.
  var WORD = "\\p{Lu}[\\p{L}\\p{N}.'\\u2019-]*";
  var LABEL = "(" + WORD + "(?: (?:" + WORD + "|\\d+|\\([^():\\[\\]]{1,24}\\))){0,3})";
  // A time, with an optional "AM" or "PM" after it. That half of the day
  // is all capitals or all small letters, so a first name such as "Pam" or
  // "Am" is not taken for one.
  var HALF = "(?:\\s?(AM|PM|am|pm|A\\.M\\.|P\\.M\\.|a\\.m\\.|p\\.m\\.)(?![\\p{L}\\p{N}]))?";
  var TIME = "(\\d{1,3}:\\d{2}(?::\\d{2})?)(?:[.,]\\d{1,3})?" + HALF;
  var SHAPES = [
    // "[00:12:34] Name: text", "00:12:34 Name: text", "(12:34) - Name: text"
    { time: 1, half: 2, name: 3, text: 4, pattern: new RegExp("^[\\[(]?" + TIME + "[\\])]?\\s*(?:[-|]\\s*)?" + LABEL + "\\s*:(?:\\s+(.*))?$", "u") },
    // "Name (12:34): text", "Name [00:12:34] text"
    { name: 1, time: 2, half: 3, text: 4, pattern: new RegExp("^" + LABEL + "\\s*[\\[(]" + TIME + "[\\])]\\s*:?(?:\\s+(.*))?$", "u") },
    // "Name  12:34" on a line of its own, with the text on the lines below
    { name: 1, time: 2, half: 3, text: 0, pattern: new RegExp("^" + LABEL + "\\s+" + TIME + "$", "u") },
    // "Name: text"
    { name: 1, time: 0, text: 2, pattern: new RegExp("^" + LABEL + "\\s*:(?:\\s+(.*))?$", "u") },
    // "[00:12:34] text", with no speaker
    { name: 0, time: 1, half: 2, text: 3, pattern: new RegExp("^[\\[(]" + TIME + "[\\])]\\s*(.+)$", "u") },
  ];

  var CUE = /^(\d{1,3}:)?(\d{2}):(\d{2})[.,]\d{1,3}\s*-->\s*(?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{1,3}(?:\s.*)?$/;

  // A speaker name, or "" when it is longer than the cap. A name is never
  // cut: a cut name could hold half of an address or of a listed word,
  // which masking would then not see as one.
  function cleanSpeaker(value) {
    var name = tidy(value).replace(/[<>]/g, "");
    return name.length > LIMITS.speaker ? "" : name;
  }

  // Reads one line against the shapes above. Only the start of a long line
  // is looked at for a name, so a very long line costs nothing extra.
  function readLine(line) {
    var head = line.length > 400 ? line.slice(0, 400) : line;
    for (var i = 0; i < SHAPES.length; i++) {
      var shape = SHAPES[i];
      var match = shape.pattern.exec(head);
      if (match === null) continue;
      var name = shape.name ? cleanSpeaker(match[shape.name]) : "";
      // A name over the cap is not a name: the line is read as text, whole.
      if (shape.name && name === "") continue;
      var text = shape.text && match[shape.text] !== undefined ? match[shape.text] : "";
      if (head !== line) text += line.slice(400);
      return { speaker: name, time: shape.time ? cleanTime(match[shape.time], match[shape.half]) : "", text: tidy(text) };
    }
    return null;
  }

  // ---- Cue files: WebVTT and SRT ----------------------------------------

  function parseCues(lines) {
    var turns = [];
    var i = 0;
    while (i < lines.length && turns.length <= LIMITS.turns) {
      var timing = CUE.exec(lines[i].trim());
      if (timing === null) {
        i++;
        continue;
      }
      var time = timing[1] ? showTime(timing[1].slice(0, -1), timing[2], timing[3]) : showTime(timing[2], timing[3]);
      i++;
      var speaker = "";
      var parts = [];
      while (i < lines.length && lines[i].trim() !== "" && CUE.exec(lines[i].trim()) === null) {
        var raw = lines[i];
        // WebVTT names a speaker in a voice tag: <v Dana Whitlock>.
        var voice = /<v(?:\.[^\s>]{0,40})?\s+([^<>]{1,80})>/i.exec(raw);
        if (voice && speaker === "") speaker = cleanSpeaker(voice[1]);
        // Markup inside a cue is display styling, not words that were said.
        var words = tidy(raw.replace(/<[^<>]{0,200}>/g, "").replace(/\{\\[^{}]{0,20}\}/g, ""));
        if (words !== "") parts.push(words);
        i++;
      }
      // A cue number that sits just above the next timing line is not text.
      if (parts.length > 0 && i < lines.length && CUE.exec(lines[i].trim()) !== null && /^\d+$/.test(parts[parts.length - 1])) parts.pop();
      var text = parts.join(" ");
      if (speaker === "") {
        var labelled = SHAPES[3].pattern.exec(text.length > 400 ? text.slice(0, 400) : text);
        if (labelled !== null && cleanSpeaker(labelled[1]) !== "") {
          speaker = cleanSpeaker(labelled[1]);
          text = tidy((labelled[2] === undefined ? "" : labelled[2]) + (text.length > 400 ? text.slice(400) : ""));
        }
      }
      if (text === "") continue;
      var last = turns.length > 0 ? turns[turns.length - 1] : null;
      // Cues split one person's sentence into pieces. Pieces that follow
      // each other from the same named speaker are joined into one turn.
      if (last !== null && speaker !== "" && last.speaker === speaker && last.text.length + text.length < LIMITS.mergeChars) last.text += " " + text;
      else turns.push({ speaker: speaker, time: time, text: text });
    }
    return turns;
  }

  // ---- Line files -------------------------------------------------------

  function parseLines(lines) {
    var turns = [];
    var labelled = 0;
    var timed = 0;
    var current = null;
    var loose = [];
    // Only a turn with words in it counts toward the cap. A speaker line
    // with nothing after it is dropped below, so counting it would stop
    // the reading one turn early and hide that it stopped.
    var filled = 0;
    for (var i = 0; i < lines.length && filled <= LIMITS.turns; i++) {
      var line = lines[i].trim();
      if (line === "") continue;
      var read = readLine(line);
      if (read === null) {
        var words = tidy(line);
        if (words === "") continue;
        if (current !== null) {
          if (current.text === "") filled++;
          current.text = current.text === "" ? words : current.text + " " + words;
        } else {
          var turn = { speaker: "", time: "", text: words };
          loose.push(turn);
          turns.push(turn);
          filled++;
        }
        continue;
      }
      if (read.speaker !== "") labelled++;
      if (read.time !== "") timed++;
      current = { speaker: read.speaker, time: read.time, text: read.text };
      turns.push(current);
      if (current.text !== "") filled++;
    }
    turns = turns.filter(function (turn) {
      return turn.text !== "";
    });
    // `more` is true when the reading stopped at the cap with lines still unread.
    return { turns: turns, more: filled > LIMITS.turns, format: turns.length === 0 ? "empty" : labelled === 0 && timed === 0 ? "plain" : timed > 0 ? "timestamped" : "speaker" };
  }

  // Reads a transcript. Returns
  //   { format, formatLabel, turns, speakers, chars, cut, tooManyTurns }
  // where a turn is { n, speaker, time, text }: n counts from 1, speaker is
  // "" when no name was found, and time is "" when no timestamp was found.
  function parse(value) {
    var raw = String(value === null || value === undefined ? "" : value);
    var text = cleanText(raw);
    var lines = text.split("\n");
    var isCues = lines.some(function (line) {
      return CUE.test(line.trim());
    });
    var format;
    var turns;
    var more = false;
    if (isCues) {
      turns = parseCues(lines);
      format = turns.length === 0 ? "empty" : /^\s*WEBVTT/.test(text) ? "vtt" : "srt";
    } else {
      var read = parseLines(lines);
      turns = read.turns;
      format = read.format;
      more = read.more;
    }
    // Set from whether the reading stopped early, as well as from the count.
    var tooMany = more || turns.length > LIMITS.turns;
    if (tooMany) turns = turns.slice(0, LIMITS.turns);
    var speakers = [];
    var seen = {};
    turns.forEach(function (turn, index) {
      turn.n = index + 1;
      if (turn.speaker === "") return;
      var id = "name:" + turn.speaker.toLowerCase();
      if (seen[id] === undefined) {
        seen[id] = speakers.length;
        speakers.push({ name: turn.speaker, turns: 0 });
      }
      speakers[seen[id]].turns++;
    });
    return {
      format: format,
      formatLabel: FORMATS[format],
      turns: turns,
      speakers: speakers,
      chars: Math.min(raw.length, LIMITS.chars),
      cut: raw.length > LIMITS.chars,
      tooManyTurns: tooMany,
    };
  }

  // The name shown for a turn's speaker.
  function speakerName(turn) {
    return turn && turn.speaker !== "" ? turn.speaker : UNKNOWN;
  }

  // Where a turn sits, in words: "Dana Whitlock, 00:12:34" or "Dana Whitlock, turn 7".
  function where(turn) {
    return speakerName(turn) + ", " + (turn.time !== "" ? turn.time : "turn " + turn.n);
  }

  var api = { LIMITS: LIMITS, UNKNOWN: UNKNOWN, FORMATS: FORMATS, tidy: tidy, cleanText: cleanText, parse: parse, speakerName: speakerName, where: where };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesTranscript = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
