// The saved field template: a list of CRM field names, each with the
// words its rule looks for, as a small JSON file to save and load.
// Pure data in, pure data out: no DOM and no network. This file is never
// given an API key, and no model takes part in anything here.
//
// The fields and the words are the user's own. Nothing here ships a named
// qualification framework: the file holds whatever list the user typed.
//
// A file that is loaded is untrusted. It is read as JSON and checked
// against a fixed shape, and every name and word in it must pass the same
// checks as one typed into the page. A file with anything else in it is
// refused whole.
(function (root) {
  "use strict";

  var FORMAT = "call-transcript-to-crm-notes field template";
  var VERSION = 1;
  var FILE_NAME = "call-transcript-to-crm-notes-fields.json";

  // The longest file that is read.
  var LIMITS = { chars: 20000 };

  var MESSAGES = {
    large: "The file is too large to be a field template, so it was not read.",
    json: "The file is not a field template from this tool.",
    version: "The file was saved by a newer version of this tool, so it was not used.",
    shape: "The file has a part that is not accepted, so none of it was used.",
  };

  function own(object, name) {
    return Object.prototype.hasOwnProperty.call(object, name);
  }

  function isPlain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function sameList(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // The text of a template file. `fields` is the list of names and
  // `words` the list of word lists beside it, one for each name.
  function serialize(fields, words) {
    var lists = Array.isArray(words) ? words : [];
    return (
      JSON.stringify(
        {
          format: FORMAT,
          version: VERSION,
          fields: fields.map(function (name, index) {
            return { name: name, words: Array.isArray(lists[index]) ? lists[index].slice() : [] };
          }),
        },
        null,
        1
      ) + "\n"
    );
  }

  // Reads the text of a template file. `Extract` is extract.js, handed in
  // for its checks on a field name and on a list of words. Returns
  // { ok, fields, words } or { ok: false, message } with fixed words.
  // A name or a word must already be in the form the page keeps it in, so
  // nothing is quietly changed on the way in.
  function read(text, Extract) {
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
    if (value.version !== VERSION || !sameList(Object.keys(value).sort(), ["fields", "format", "version"])) return bad;
    if (!Array.isArray(value.fields)) return bad;
    var names = [];
    var lists = [];
    for (var i = 0; i < value.fields.length; i++) {
      var entry = value.fields[i];
      if (!isPlain(entry) || !sameList(Object.keys(entry).sort(), ["name", "words"])) return bad;
      if (typeof entry.name !== "string" || !Array.isArray(entry.words)) return bad;
      var clean = Extract.normalizeFieldWords(entry.words);
      if (clean === null || !sameList(clean, entry.words)) return bad;
      names.push(entry.name);
      lists.push(clean);
    }
    var fields = Extract.normalizeFields(names);
    if (fields === null || !sameList(fields, names)) return bad;
    return { ok: true, fields: fields, words: lists };
  }

  var api = { FORMAT: FORMAT, VERSION: VERSION, FILE_NAME: FILE_NAME, LIMITS: LIMITS, MESSAGES: MESSAGES, serialize: serialize, read: read };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CallNotesTemplate = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
