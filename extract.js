// The no-key mode. Pulls out of a transcript only what fixed rules can
// find: lines that hold a commitment word, lines from the buyer that hold
// an objection word, names next to a job title, numbers with a unit, dates,
// and questions that no one seems to have answered. Pure data in, pure data
// out: no DOM and no network.
//
// It never writes a sentence of its own. Every line it returns is a piece
// of the transcript, copied as it stands, with who said it and when. It
// does not understand what it reads, so it misses anything worded in a way
// the rules below do not expect, and it can match a word used in another sense.
(function (root) {
  "use strict";

  var LIMITS = {
    // The word lists: words in a list, letters in a word.
    words: 40,
    word: 40,
    // The CRM field list.
    fields: 12,
    field: 40,
    // The words a field's own rule looks for.
    fieldWords: 12,
    // The most of each thing that is kept, and the longest quote.
    steps: 40,
    objections: 30,
    people: 30,
    numbers: 40,
    dates: 40,
    mentions: 20,
    questions: 20,
    quote: 300,
    title: 80,
    sentences: 6000,
  };

  // The words the page starts with. They are examples to edit, not a
  // standard. A word matches at the start of a word, so "schedule" also
  // finds "scheduled".
  var DEFAULT_WORDS = {
    commitment: [
      "i'll", "i will", "we'll", "we will", "let me", "i can send", "we can send", "will send", "send over", "follow up", "get back to you", "set up", "schedule", "introduce",
      "by monday", "by tuesday", "by wednesday", "by thursday", "by friday", "by end of", "by next", "next week", "tomorrow",
    ],
    objection: [
      "concern", "worried", "worry", "expensive", "too much", "too high", "not sure", "risk", "problem", "issue", "can't", "cannot", "won't", "don't have", "hesitant", "pushback",
      "locked in", "already have", "already use", "not a priority", "too long",
    ],
    // Names to look for, such as a competitor or a tool. Empty until you add some.
    lookFor: [],
  };

  // The CRM fields the page starts with. Examples to edit, not a standard.
  var DEFAULT_FIELDS = ["Next step", "Next step date", "Stage evidence", "Decision process", "Timeline", "Budget stated"];

  // Phrases in a reply that put an answer off. Fixed, not editable.
  var PUT_OFFS = ["get back to you", "not sure", "don't know", "do not know", "i'll check", "i will check", "need to check", "have to check", "find out", "circle back", "no idea", "can't say", "cannot say"];

  var ABBREVIATIONS = ["mr", "mrs", "ms", "dr", "inc", "ltd", "co", "corp", "vs", "etc", "st", "no", "jr", "sr", "e.g", "i.e", "approx", "est"];

  var NEEDS = "Needs a model or a person.";
  var OWN_NEEDS = "None of this field's words were found. Needs a model or a person.";

  function isPlain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function straight(text) {
    return text.replace(/[\u2018\u2019\u201b\u2032]/g, "'");
  }

  // ---- The word lists and the field list --------------------------------

  function cleanWord(value) {
    if (typeof value !== "string") return null;
    var text = straight(value).replace(/\s+/g, " ").trim().toLowerCase();
    if (text.length < 2 || text.length > LIMITS.word) return null;
    // Letters, digits and a few marks. Nothing that could be a pattern.
    return /^[\p{L}\p{N}][\p{L}\p{N} &+.'\/-]*$/u.test(text) ? text : null;
  }

  // Checks one list of words. Returns a clean copy, or null if any word is
  // off or there are too many. `allowEmpty` is for the names to look for.
  function normalizeWordList(list, allowEmpty) {
    if (!Array.isArray(list) || list.length > LIMITS.words) return null;
    if (list.length === 0) return allowEmpty ? [] : null;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var word = cleanWord(list[i]);
      if (word === null) return null;
      if (out.indexOf(word) === -1) out.push(word);
    }
    return out;
  }

  function defaultWords() {
    return { commitment: DEFAULT_WORDS.commitment.slice(), objection: DEFAULT_WORDS.objection.slice(), lookFor: [] };
  }

  function wordsText(list) {
    return list.join(", ");
  }

  // Reads a typed list: words with commas or line breaks between them.
  // Returns { ok, words } or { ok: false, message }.
  function parseWords(text, allowEmpty) {
    var bad = {
      ok: false,
      message: "That list has a part that is not accepted. Use up to " + LIMITS.words + " words or short phrases, each 2 to " + LIMITS.word + " characters of letters, digits and spaces, with commas between them.",
    };
    if (typeof text !== "string") return bad;
    var parts = text
      .split(/[,\n]/)
      .map(function (part) {
        return part.trim();
      })
      .filter(function (part) {
        return part !== "";
      });
    if (parts.length === 0 && !allowEmpty) return { ok: false, message: "That list is empty. Add a word, or reset the lists." };
    var words = normalizeWordList(parts, allowEmpty);
    return words === null ? bad : { ok: true, words: words };
  }

  function cleanField(value) {
    if (typeof value !== "string") return null;
    var text = value.replace(/\s+/g, " ").trim();
    if (text.length < 2 || text.length > LIMITS.field) return null;
    return /^[\p{L}\p{N}][\p{L}\p{N} &+.'\/()-]*$/u.test(text) ? text : null;
  }

  function normalizeFields(list) {
    if (!Array.isArray(list) || list.length === 0 || list.length > LIMITS.fields) return null;
    var out = [];
    var seen = [];
    for (var i = 0; i < list.length; i++) {
      var field = cleanField(list[i]);
      if (field === null || seen.indexOf(field.toLowerCase()) !== -1) return null;
      seen.push(field.toLowerCase());
      out.push(field);
    }
    return out;
  }

  function defaultFields() {
    return DEFAULT_FIELDS.slice();
  }

  // Reads the typed field list, one name on a line.
  function parseFields(text) {
    if (typeof text !== "string") return { ok: false, message: "The field list could not be read." };
    var lines = text.split(/\r?\n/).filter(function (line) {
      return line.trim() !== "";
    });
    if (lines.length === 0) return { ok: false, message: "The field list is empty. Add a field name on a line, or reset the list." };
    var fields = normalizeFields(lines);
    if (fields === null)
      return {
        ok: false,
        message: "The field list has a part that is not accepted. Use up to " + LIMITS.fields + " names, each on its own line, each used once, 2 to " + LIMITS.field + " characters of letters, digits and spaces.",
      };
    return { ok: true, fields: fields };
  }

  // The words of one field's own rule. An empty list means the field has
  // none. Returns a clean copy, or null if a word is off or there are too many.
  function normalizeFieldWords(list) {
    if (!Array.isArray(list) || list.length > LIMITS.fieldWords) return null;
    return normalizeWordList(list, true);
  }

  // Reads the typed field list when a line may carry a rule of its own:
  // a name, then a colon, then the words to look for with commas between
  // them, as in "Sign-off: sign off, approves". A line with no colon is a
  // name alone. Returns { ok, fields, words } with one list of words for
  // each field, or { ok: false, message }.
  function parseFieldRules(text) {
    if (typeof text !== "string") return { ok: false, message: "The field list could not be read." };
    var lines = text.split(/\r?\n/).filter(function (line) {
      return line.trim() !== "";
    });
    if (lines.length === 0) return { ok: false, message: "The field list is empty. Add a field name on a line, or reset the list." };
    var bad = {
      ok: false,
      message:
        "The field list has a part that is not accepted. Use up to " + LIMITS.fields + " names, each on its own line, each used once, 2 to " + LIMITS.field +
        " characters of letters, digits and spaces. A name may be followed by a colon and up to " + LIMITS.fieldWords + " words or short phrases to look for, with commas between them.",
    };
    var names = [];
    var words = [];
    for (var i = 0; i < lines.length; i++) {
      var colon = lines[i].indexOf(":");
      names.push(colon === -1 ? lines[i] : lines[i].slice(0, colon));
      var parts = (colon === -1 ? "" : lines[i].slice(colon + 1))
        .split(",")
        .map(function (part) {
          return part.trim();
        })
        .filter(function (part) {
          return part !== "";
        });
      var list = normalizeFieldWords(parts);
      if (list === null) return bad;
      words.push(list);
    }
    var fields = normalizeFields(names);
    return fields === null ? bad : { ok: true, fields: fields, words: words };
  }

  // The field list as text for the box: a name on a line, with its words after a colon when it has any.
  function fieldRulesText(fields, words) {
    return fields
      .map(function (name, index) {
        var list = Array.isArray(words) && Array.isArray(words[index]) ? words[index] : [];
        return list.length > 0 ? name + ": " + list.join(", ") : name;
      })
      .join("\n");
  }

  // ---- Sentences --------------------------------------------------------

  // Splits a turn into sentences. Each one is a piece of the turn as it
  // stands, trimmed, so it can be shown as a quote.
  function splitSentences(text) {
    var out = [];
    var line = String(text);
    var start = 0;
    var finder = /[.!?]+["')\]]*\s+(?=["'(\[]?[\p{Lu}\p{N}])/gu;
    var match;
    while ((match = finder.exec(line)) !== null && out.length < 400) {
      var before = line.slice(Math.max(start, match.index - 12), match.index);
      var word = /([\p{L}.]+)$/u.exec(before);
      var last = word ? word[1].toLowerCase() : "";
      // "Inc. Acme" and "J. Smith" are not the end of a sentence.
      if (line.charAt(match.index) === "." && (ABBREVIATIONS.indexOf(last) !== -1 || /^\p{L}$/u.test(last))) continue;
      var piece = line.slice(start, match.index + match[0].length).trim();
      if (piece.length > 1) out.push(piece);
      start = match.index + match[0].length;
    }
    var rest = line.slice(start).trim();
    if (rest.length > 1) out.push(rest);
    return out;
  }

  // A quote no longer than the cap. A long sentence is cut to a span
  // around the place of interest, on word breaks, and stays a verbatim
  // piece of the sentence.
  function quoteAround(sentence, at) {
    if (sentence.length <= LIMITS.quote) return sentence;
    var from = Math.max(0, Math.min(at - 80, sentence.length - LIMITS.quote));
    if (from > 0) {
      var space = sentence.indexOf(" ", from);
      if (space !== -1 && space < from + 40) from = space + 1;
    }
    var piece = sentence.slice(from, from + LIMITS.quote);
    if (from + LIMITS.quote < sentence.length) {
      var lastSpace = piece.lastIndexOf(" ");
      if (lastSpace > LIMITS.quote - 40) piece = piece.slice(0, lastSpace);
    }
    return piece.trim();
  }

  function escapeForPattern(text) {
    // A hyphen needs no escape outside a set, and escaping one is an error in a Unicode pattern.
    return text.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
  }

  // One pattern for a list of words. Each word must begin at the start of
  // a word in the text. The words are escaped, so none can act as a pattern.
  function wordPattern(words) {
    if (words.length === 0) return null;
    var parts = words
      .slice()
      .sort(function (a, b) {
        return b.length - a.length;
      })
      .map(function (word) {
        return escapeForPattern(word).replace(/ /g, "\\s+");
      });
    return new RegExp("(?:^|[^\\p{L}\\p{N}])(" + parts.join("|") + ")", "iu");
  }

  // ---- People with titles -----------------------------------------------

  var NAME_WORD = "\\p{Lu}(?:['\\u2019]\\p{Lu})?\\p{Ll}+(?:[-'\\u2019]\\p{Lu}?\\p{Ll}+)*";
  var FULL_NAME = NAME_WORD + "(?: " + NAME_WORD + "){1,2}";
  var TITLE_WORDS =
    "chief|ceo|cfo|coo|cto|cro|cmo|cio|ciso|vp|svp|evp|vice president|head of|director|manager|founder|co-founder|president|owner|partner|lead|officer|controller|analyst|engineer|architect|" +
    "administrator|admin|coordinator|specialist|buyer|supervisor|planner|executive|consultant|counsel|procurement";
  var TITLE_WORD = new RegExp("(?:^|[^\\p{L}])(?:" + TITLE_WORDS + ")(?![\\p{L}])", "iu");
  var NAME_THEN_TITLE = new RegExp("(" + FULL_NAME + ")(?:,\\s+|\\s+[-|]\\s+|\\s*\\(|\\s+(?:is|as)\\s+)([^\\n]{2,100})", "gu");
  var TITLE_THEN_NAME = new RegExp("(?:^|[^\\p{L}])(?:our|their|the|my|your)\\s+([\\p{L} -]{2,40}?),?\\s+(" + FULL_NAME + ")", "gu");
  // Words that start a sentence and so are not a first name.
  var NOT_A_NAME = [
    "the", "our", "their", "this", "that", "these", "those", "in", "on", "at", "by", "for", "with", "from", "since", "after", "before", "last", "next", "when", "while", "also", "and", "but",
    "thanks", "thank", "hello", "hi", "dear", "yes", "no", "okay", "ok", "good", "great", "sure", "well", "so", "then", "happy", "understood", "january", "february", "march", "april", "may",
    "june", "july", "august", "september", "october", "november", "december", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  ];

  function cleanName(text) {
    var words = text.split(" ");
    while (words.length > 0 && NOT_A_NAME.indexOf(words[0].toLowerCase()) !== -1) words.shift();
    if (words.length < 2) return null;
    for (var i = 0; i < words.length; i++) if (NOT_A_NAME.indexOf(words[i].toLowerCase()) !== -1) return null;
    return words.join(" ");
  }

  // The words after a name, cut where a title would end. Returns the title
  // or null when the words hold no job title.
  function cleanTitle(text) {
    var title = text.replace(/^(?:(?:the|our|its|their|a|an|new|my)\s+)+/i, "");
    var stop = /[.;|)\n,?!]|\s(?:said|says|told|who|has|had|will|is|was|joined|leads|runs|at|from|since|in|on|to|with|and|approves|signs|needs)\s/i.exec(title + " ");
    if (stop) title = title.slice(0, stop.index);
    title = title.trim();
    if (title.length < 2 || title.length > LIMITS.title) return null;
    return TITLE_WORD.test(title) ? title : null;
  }

  // ---- Numbers with units -----------------------------------------------

  var UNITS =
    "seats|users|licenses|licences|logins|reps|sellers|agents|people|employees|staff|planners|teams|locations|sites|depots|stores|offices|warehouses|customers|accounts|contacts|records|leads|deals|" +
    "calls|months|weeks|days|years|hours|minutes";
  // Digits, with a comma only between digits, so the comma after "$50,000," is not taken.
  var NUMBER = "\\d+(?:,\\d+)*(?:\\.\\d+)?";
  var SCALE = "(?:k|m|mm|bn|b|million|billion|thousand)";
  var NUMBER_KINDS = [
    {
      kind: "Money",
      pattern: new RegExp(
        "(?:[$\\u20ac\\u00a3]\\s?" + NUMBER + "(?:\\s?" + SCALE + "(?![\\p{L}]))?|(?<![\\p{L}])(?:USD|EUR|GBP)\\s?" + NUMBER + "(?:\\s?" + SCALE + "(?![\\p{L}]))?|(?<![\\p{L}\\p{N}.,])" +
          NUMBER + "(?:\\s" + SCALE + ")?\\s(?:dollars|euros|pounds)(?![\\p{L}]))",
        "giu"
      ),
    },
    { kind: "Percent", pattern: new RegExp("(?<![\\p{L}\\p{N}.,])" + NUMBER + "\\s?(?:%|percent(?![\\p{L}]))", "giu") },
    { kind: "Count", pattern: new RegExp("(?<![\\p{L}\\p{N}.,:$\\u20ac\\u00a3])" + NUMBER + "\\+?(?:\\s[\\p{Ll}-]+)?\\s(?:" + UNITS + ")(?![\\p{L}])", "giu") },
  ];

  // ---- The extraction ---------------------------------------------------

  // Reads a parsed transcript. `options` is
  //   { callDate, sellers, words, fields, fieldWords }
  // callDate   "YYYY-MM-DD" or "" when none is set
  // sellers    the names of the speakers on the seller's side
  // words      { commitment, objection, lookFor }, already checked
  // fields     the CRM field names, already checked
  // fieldWords the words of each field's own rule, one list for each
  //            field, already checked. Left out, no field has a rule of its own
  // `Dates` is dates.js, handed in so this file loads nothing itself.
  function extract(parsed, options, Dates) {
    var turns = parsed && Array.isArray(parsed.turns) ? parsed.turns : [];
    var opts = isPlain(options) ? options : {};
    var call = Dates.parseIso(typeof opts.callDate === "string" ? opts.callDate : "");
    var words = isPlain(opts.words) ? opts.words : defaultWords();
    var fields = Array.isArray(opts.fields) ? opts.fields : defaultFields();
    var sellerNames = (Array.isArray(opts.sellers) ? opts.sellers : []).map(function (name) {
      return String(name).toLowerCase();
    });
    var named = turns.some(function (turn) {
      return turn.speaker !== "";
    });
    var sidesKnown =
      sellerNames.length > 0 &&
      turns.some(function (turn) {
        return turn.speaker !== "" && sellerNames.indexOf(turn.speaker.toLowerCase()) !== -1;
      });

    // "seller", "buyer", or "" when it is not known.
    function side(turn) {
      if (!sidesKnown || turn.speaker === "") return "";
      return sellerNames.indexOf(turn.speaker.toLowerCase()) !== -1 ? "seller" : "buyer";
    }

    function place(turn) {
      return { turn: turn.n, speaker: turn.speaker, time: turn.time, side: side(turn) };
    }

    var commitment = wordPattern(words.commitment || []);
    var objection = wordPattern(words.objection || []);
    var lookFor = (words.lookFor || []).map(function (word) {
      return { word: word, pattern: wordPattern([word]), count: 0, first: null };
    });
    // A field with words of its own: the first line that holds one of them.
    var given = Array.isArray(opts.fieldWords) ? opts.fieldWords : [];
    var ownRules = fields.map(function (field, index) {
      var list = Array.isArray(given[index]) ? given[index] : [];
      return list.length === 0 ? null : { pattern: wordPattern(list), count: 0, first: null };
    });

    var out = {
      sidesKnown: sidesKnown,
      named: named,
      callDateSet: call !== null,
      steps: [],
      objections: [],
      people: [],
      numbers: [],
      dates: [],
      mentions: [],
      questions: [],
      fields: [],
      counts: { steps: 0, objections: 0, questions: 0 },
    };

    var seenPeople = {};
    var seenNumbers = {};
    var seenDates = {};
    var total = 0;
    var budget = null;
    // Each turn's sentences, kept for the question check further down.
    var sentencesOf = [];

    function addPerson(name, title, quote, turn) {
      var clean = cleanName(name);
      if (clean === null || title === null) return;
      var id = "p:" + clean.toLowerCase();
      if (seenPeople[id] !== undefined) return;
      if (out.people.length >= LIMITS.people) return;
      seenPeople[id] = out.people.length;
      var entry = place(turn);
      entry.name = clean;
      entry.title = title;
      entry.quote = quote;
      out.people.push(entry);
    }

    turns.forEach(function (turn) {
      var sentences = total < LIMITS.sentences ? splitSentences(turn.text) : [];
      total += sentences.length;
      sentencesOf.push(sentences);
      sentences.forEach(function (sentence) {
        var plain = straight(sentence);
        var found = Dates.findResolved(plain, call);
        var match;

        // Commitment lines.
        match = commitment === null ? null : commitment.exec(plain);
        if (match !== null) {
          out.counts.steps++;
          if (out.steps.length < LIMITS.steps) {
            var step = place(turn);
            step.owner = turn.speaker;
            step.word = match[1].toLowerCase().replace(/\s+/g, " ");
            step.quote = quoteAround(sentence, match.index);
            step.dates = found.map(function (date) {
              return { text: date.text, label: date.label, iso: date.iso };
            });
            // The due date is the first date in the line that could be worked out.
            var due = found.filter(function (date) {
              return date.label !== "";
            })[0];
            // `due` is what it works out to, `dueText` the words as they were said.
            step.due = due ? due.label : "";
            step.dueIso = due ? due.iso : "";
            step.dueText = found.length > 0 ? (due || found[0]).text : "";
            out.steps.push(step);
          }
        }

        // Objection lines. When the seller's side is known, only the other side counts.
        match = objection === null ? null : objection.exec(plain);
        if (match !== null && side(turn) !== "seller") {
          out.counts.objections++;
          if (out.objections.length < LIMITS.objections) {
            var concern = place(turn);
            concern.word = match[1].toLowerCase().replace(/\s+/g, " ");
            concern.quote = quoteAround(sentence, match.index);
            out.objections.push(concern);
          }
        }

        // A name next to a job title.
        NAME_THEN_TITLE.lastIndex = 0;
        while ((match = NAME_THEN_TITLE.exec(sentence)) !== null) {
          addPerson(match[1], cleanTitle(match[2]), quoteAround(sentence, match.index), turn);
          NAME_THEN_TITLE.lastIndex = match.index + match[1].length;
        }
        TITLE_THEN_NAME.lastIndex = 0;
        while ((match = TITLE_THEN_NAME.exec(sentence)) !== null) {
          addPerson(match[2], TITLE_WORD.test(match[1]) ? match[1].trim() : null, quoteAround(sentence, match.index), turn);
        }

        // Numbers with a unit.
        NUMBER_KINDS.forEach(function (entry) {
          entry.pattern.lastIndex = 0;
          var hit;
          while ((hit = entry.pattern.exec(sentence)) !== null) {
            var text = hit[0].trim();
            var id = "n:" + text.toLowerCase();
            if (entry.kind === "Money" && budget === null && /budget/i.test(sentence)) {
              budget = place(turn);
              budget.value = text;
              budget.quote = quoteAround(sentence, hit.index);
            }
            if (seenNumbers[id] !== undefined || out.numbers.length >= LIMITS.numbers) continue;
            seenNumbers[id] = true;
            var number = place(turn);
            number.kind = entry.kind;
            number.text = text;
            out.numbers.push(number);
          }
        });

        // Dates, with what each works out to.
        found.forEach(function (date) {
          var id = "d:" + date.text.toLowerCase() + "|" + date.label;
          if (seenDates[id] !== undefined || out.dates.length >= LIMITS.dates) return;
          seenDates[id] = true;
          var entry = place(turn);
          entry.text = date.text;
          entry.label = date.label;
          entry.iso = date.iso;
          entry.relative = date.relative;
          out.dates.push(entry);
        });

        // Fields with words of their own, from any speaker.
        ownRules.forEach(function (rule) {
          if (rule === null) return;
          var hit = rule.pattern.exec(plain);
          if (hit === null) return;
          rule.count++;
          if (rule.first === null) {
            rule.first = place(turn);
            rule.first.quote = quoteAround(sentence, hit.index);
          }
        });

        // Names the user asked to look for.
        lookFor.forEach(function (entry) {
          var hit = entry.pattern.exec(plain);
          if (hit === null) return;
          entry.count++;
          if (entry.first === null) {
            entry.first = place(turn);
            entry.first.quote = quoteAround(sentence, hit.index);
          }
        });
      });
    });

    lookFor.slice(0, LIMITS.mentions).forEach(function (entry) {
      if (entry.first === null) return;
      var mention = entry.first;
      mention.word = entry.word;
      mention.count = entry.count;
      out.mentions.push(mention);
    });

    // Questions with no answer after them. A simple check, not a reading
    // of the call: it looks only at the next turn from someone else.
    if (named) {
      turns.forEach(function (turn, index) {
        if (turn.speaker === "") return;
        var asked = sentencesOf[index].filter(function (sentence) {
          return /\?["')\]]*$/.test(sentence);
        });
        if (asked.length === 0) return;
        var reply = null;
        for (var j = index + 1; j < turns.length && j <= index + 4 && reply === null; j++) {
          var other = turns[j];
          if (other.speaker === "") continue;
          var across = side(turn) !== "" ? side(other) !== side(turn) : other.speaker.toLowerCase() !== turn.speaker.toLowerCase();
          if (across) reply = other;
        }
        var reason = "";
        if (reply === null) reason = "No reply from " + (sidesKnown ? "the other side" : "another speaker") + " followed.";
        else {
          var replyText = straight(reply.text).toLowerCase();
          var replySentences = sentencesOf[reply.n - 1];
          var onlyQuestions =
            replySentences.length > 0 &&
            replySentences.every(function (sentence) {
              return /\?["')\]]*$/.test(sentence);
            });
          if (
            PUT_OFFS.some(function (phrase) {
              return replyText.indexOf(phrase) !== -1;
            })
          )
            reason = "The reply put the answer off.";
          else if (onlyQuestions) reason = "The reply was another question.";
        }
        if (reason === "") return;
        asked.forEach(function (sentence) {
          out.counts.questions++;
          if (out.questions.length >= LIMITS.questions) return;
          var question = place(turn);
          question.quote = quoteAround(sentence, Math.max(0, sentence.length - LIMITS.quote));
          question.reason = reason;
          question.reply = reply === null ? null : { turn: reply.n, speaker: reply.speaker, time: reply.time };
          out.questions.push(question);
        });
      });
    }

    // The CRM fields. Three have a rule, and a field with words of its own
    // has that rule in their place. The rest need a model or a person.
    var next = null;
    out.steps.forEach(function (step) {
      if (step.dueIso === "") return;
      if (next === null || step.dueIso < next.dueIso) next = step;
    });
    if (next === null && out.steps.length > 0) next = out.steps[out.steps.length - 1];
    fields.forEach(function (field, index) {
      var id = field.toLowerCase();
      var row = { field: field, value: "", quote: "", turn: 0, speaker: "", time: "", needs: true, note: NEEDS };
      var rule = ownRules[index];
      function fill(value, from) {
        row.value = value;
        row.quote = from.quote;
        row.turn = from.turn;
        row.speaker = from.speaker;
        row.time = from.time;
        row.needs = false;
        row.note = "";
      }
      if (rule !== null) {
        // The suggested value is the line itself. The rules never reword it.
        row.own = true;
        row.lines = rule.count;
        if (rule.first !== null) fill(rule.first.quote, rule.first);
        else row.note = OWN_NEEDS;
      } else if (id === "next step" && next !== null) fill(next.quote, next);
      else if (id === "next step date" && next !== null && next.dueText !== "") fill(next.due !== "" ? next.due : next.dueText, next);
      else if (id === "budget stated" && budget !== null) fill(budget.value, budget);
      else if (id === "next step" || id === "next step date" || id === "budget stated") row.note = "The rules found nothing for this field.";
      out.fields.push(row);
    });

    return out;
  }

  var api = {
    LIMITS: LIMITS,
    DEFAULT_WORDS: DEFAULT_WORDS,
    DEFAULT_FIELDS: DEFAULT_FIELDS,
    PUT_OFFS: PUT_OFFS,
    NEEDS: NEEDS,
    OWN_NEEDS: OWN_NEEDS,
    cleanWord: cleanWord,
    normalizeWordList: normalizeWordList,
    defaultWords: defaultWords,
    wordsText: wordsText,
    parseWords: parseWords,
    normalizeFields: normalizeFields,
    defaultFields: defaultFields,
    parseFields: parseFields,
    normalizeFieldWords: normalizeFieldWords,
    parseFieldRules: parseFieldRules,
    fieldRulesText: fieldRulesText,
    splitSentences: splitSentences,
    quoteAround: quoteAround,
    extract: extract,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesExtract = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
