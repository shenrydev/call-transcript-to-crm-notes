// Tests for finding dates in a line and working out the day each means,
// counted from the date of the call.
const test = require("node:test");
const assert = require("node:assert/strict");
const Dates = require("../dates.js");

// What one line works out to, as "text = label" pairs.
const worked = (line, callDate) => Dates.findResolved(line, callDate === undefined ? null : Dates.parseIso(callDate)).map((date) => date.text + " = " + date.label);
const one = (line, callDate) => {
  const found = Dates.findResolved(line, Dates.parseIso(callDate));
  assert.equal(found.length, 1, line);
  return found[0];
};

// ---- The call date ----

for (const [text, ok] of [
  ["2026-12-15", true],
  ["2028-02-29", true],
  ["2027-02-29", false],
  ["2026-13-01", false],
  ["2026-04-31", false],
  ["2026-00-10", false],
  ["12/15/2026", false],
  ["2026-12-15T10:00", false],
  ["", false],
  ["tomorrow", false],
]) {
  test(`a call date of "${text}" is ${ok ? "accepted" : "refused"}`, () => {
    assert.equal(Dates.parseIso(text) !== null, ok);
  });
}

for (const value of [null, undefined, 20261215, {}, []]) {
  test(`a call date of the wrong kind (${JSON.stringify(value)}) is refused`, () => {
    assert.equal(Dates.parseIso(value), null);
  });
}

test("a date goes to a day count and back unchanged", () => {
  for (const text of ["1999-12-31", "2000-02-29", "2026-12-15", "2027-01-01", "2100-02-28"]) assert.equal(Dates.isoOf(Dates.parseIso(text)), text);
});

test("leap years follow the calendar rule", () => {
  assert.deepEqual([2024, 2026, 2028, 2100, 2000].map(Dates.isLeap), [true, false, true, false, true]);
  assert.deepEqual([Dates.lastDay(2028, 2), Dates.lastDay(2027, 2), Dates.lastDay(2026, 4), Dates.lastDay(2026, 12)], [29, 28, 30, 31]);
});

test("2026-12-15 is a Tuesday", () => {
  assert.equal(Dates.DAYS[Dates.fromCount(Dates.parseIso("2026-12-15")).weekday], "tuesday");
});

// ---- Weekdays ----

for (const [line, call, expected] of [
  ["I'll send it by Friday.", "2026-12-15", "2026-12-18"],
  ["Let us meet on Tuesday.", "2026-12-15", "2026-12-22"],
  ["Done before Wednesday.", "2026-12-15", "2026-12-16"],
  ["See you this Thursday.", "2026-12-15", "2026-12-17"],
  ["by next Thursday", "2026-12-15", "2026-12-24"],
  ["next Monday works", "2026-12-15", "2026-12-21"],
  ["by Friday", "2026-12-18", "2026-12-25"],
  ["by Monday", "2026-12-19", "2026-12-21"],
  ["next Friday", "2026-12-19", "2026-12-25"],
  ["by Friday", "2026-12-30", "2027-01-01"],
  ["on Monday", "2028-02-26", "2028-02-28"],
  ["on Thursday", "2028-02-26", "2028-03-02"],
  ["on Thursday", "2027-02-26", "2027-03-04"],
]) {
  test(`"${line}" on a call of ${call} is ${expected}`, () => {
    const date = one(line, call);
    assert.equal(date.iso, expected);
    assert.equal(date.relative, true);
  });
}

test("a weekday with no lead word is not read as a date", () => {
  assert.deepEqual(worked("It takes six hours every Monday.", "2026-12-15"), []);
  assert.deepEqual(worked("Friday afternoons are quiet.", "2026-12-15"), []);
});

// ---- Words and spans ----

for (const [line, call, expected] of [
  ["I'll do it today.", "2026-12-15", "2026-12-15"],
  ["Let us talk tomorrow.", "2026-12-15", "2026-12-16"],
  ["tomorrow", "2026-12-31", "2027-01-01"],
  ["tomorrow", "2028-02-28", "2028-02-29"],
  ["tomorrow", "2027-02-28", "2027-03-01"],
  ["by end of day", "2026-12-15", "2026-12-15"],
  ["in 3 days", "2026-12-30", "2027-01-02"],
  ["in two weeks", "2026-12-15", "2026-12-29"],
  ["in a week", "2026-12-28", "2027-01-04"],
  ["in a couple of weeks", "2026-12-15", "2026-12-29"],
  ["two weeks from now", "2026-12-15", "2026-12-29"],
  ["10 days from today", "2027-02-20", "2027-03-02"],
  ["in one month", "2027-01-31", "2027-02-28"],
  ["in one month", "2028-01-31", "2028-02-29"],
  ["in a month", "2026-12-31", "2027-01-31"],
  ["in 2 months", "2026-12-31", "2027-02-28"],
  ["in three months", "2026-11-30", "2027-02-28"],
  ["in 12 months", "2028-02-29", "2029-02-28"],
  ["end of the week", "2026-12-15", "2026-12-18"],
  ["end of week", "2026-12-19", "2026-12-25"],
  ["end of next week", "2026-12-15", "2026-12-25"],
  ["end of the month", "2026-12-15", "2026-12-31"],
  ["end of the month", "2027-02-10", "2027-02-28"],
  ["end of the month", "2028-02-10", "2028-02-29"],
  ["end of the month", "2026-04-30", "2026-04-30"],
  ["end of next month", "2026-12-15", "2027-01-31"],
  ["end of next month", "2027-01-31", "2027-02-28"],
  ["end of the quarter", "2026-12-15", "2026-12-31"],
  ["end of quarter", "2027-02-01", "2027-03-31"],
  ["end of next quarter", "2026-12-15", "2027-03-31"],
  ["end of the year", "2026-12-15", "2026-12-31"],
  ["end of next year", "2026-12-15", "2027-12-31"],
]) {
  test(`"${line}" on a call of ${call} is ${expected}`, () => {
    assert.equal(one(line, call).iso, expected);
  });
}

for (const [line, call, label] of [
  ["next week", "2026-12-15", "week starting 2026-12-21"],
  ["next week", "2026-12-29", "week starting 2027-01-04"],
  ["next week", "2026-12-20", "week starting 2026-12-21"],
  ["next month", "2026-12-15", "month of 2027-01"],
  ["next month", "2027-01-31", "month of 2027-02"],
  ["next quarter", "2026-12-15", "quarter ending 2027-03-31"],
  ["next quarter", "2026-05-15", "quarter ending 2026-09-30"],
  ["by Q3", "2026-12-15", "quarter ending 2027-09-30"],
  ["by Q1", "2027-02-01", "quarter ending 2027-03-31"],
  ["in Q2 2027", "2026-12-15", "quarter ending 2027-06-30"],
  ["in Q4 of 2026", "2025-01-01", "quarter ending 2026-12-31"],
  ["by March 2027", "2026-12-15", "month of 2027-03"],
]) {
  test(`"${line}" on a call of ${call} is shown as "${label}", with no single day`, () => {
    const date = one(line, call);
    assert.equal(date.label, label);
    assert.equal(date.iso, "");
  });
}

// ---- Dates with a month ----

for (const [line, call, expected] of [
  ["live by March 1", "2026-12-15", "2027-03-01"],
  ["live by March 1", "2027-03-01", "2027-03-01"],
  ["live by March 1", "2027-03-02", "2028-03-01"],
  ["on December 31", "2026-12-15", "2026-12-31"],
  ["on January 15th", "2026-12-15", "2027-01-15"],
  ["the 15th of January", "2026-12-15", "2027-01-15"],
  ["by the 15th of January", "2026-12-15", "2027-01-15"],
  ["on 3 Feb", "2026-12-15", "2027-02-03"],
  ["Feb 29", "2026-12-15", "2028-02-29"],
  ["February 29", "2028-03-01", "2032-02-29"],
  ["Sept. 5", "2026-12-15", "2027-09-05"],
  ["March 3, 2026", "2026-12-15", "2026-03-03"],
  ["3 March 2026", "2026-12-15", "2026-03-03"],
  ["March 3rd 2031", "2026-12-15", "2031-03-03"],
  ["2027-01-20", "2026-12-15", "2027-01-20"],
  ["by the 20th", "2026-12-15", "2026-12-20"],
  ["by the 10th", "2026-12-15", "2027-01-10"],
  ["on the 31st", "2027-02-10", "2027-03-31"],
  ["on the 30th", "2027-01-31", "2027-03-30"],
  ["by the 15th", "2026-12-15", "2026-12-15"],
]) {
  test(`"${line}" on a call of ${call} is ${expected}`, () => {
    assert.equal(one(line, call).iso, expected);
  });
}

test("a date with a year does not depend on the call date", () => {
  assert.deepEqual(worked("signed on March 3, 2026 and due 2027-01-20"), ["March 3, 2026 = 2026-03-03", "2027-01-20 = 2027-01-20"]);
  assert.equal(Dates.findResolved("March 3, 2026", null)[0].relative, false);
});

test("with no call date, a relative date is found but not worked out", () => {
  const found = Dates.findResolved("I'll send it by Friday, or in two weeks, or on March 1.", null);
  assert.deepEqual(found.map((date) => [date.text, date.label, date.iso, date.relative]), [
    ["by Friday", "", "", true],
    ["in two weeks", "", "", true],
    ["March 1", "", "", true],
  ]);
});

test("a date that is not on the calendar is found and left blank", () => {
  assert.deepEqual(worked("2027-02-30 and April 31, 2027", "2026-12-15"), ["2027-02-30 = ", "April 31, 2027 = "]);
  assert.deepEqual(worked("on the 45th", "2026-12-15"), ["on the 45th = "]);
});

test("several dates in one line come back in the order they were said", () => {
  assert.deepEqual(worked("I'll send the proposal by next Thursday, and we will meet in two weeks, then decide by end of the month.", "2026-12-15"), [
    "by next Thursday = 2026-12-24",
    "in two weeks = 2026-12-29",
    "end of the month = 2026-12-31",
  ]);
});

test("the verb may is not read as the month", () => {
  assert.deepEqual(worked("we may 5 or 6 times a year, and 2 may not", "2026-12-15"), []);
  assert.deepEqual(worked("on May 5", "2026-12-15"), ["May 5 = 2027-05-05"]);
});

for (const line of ["14 depots", "6 marketing hires", "version 2.1 of the plan", "call 555-0142", "3/4 of the team", "03/04/2027", "in a bit", "the 1st option", "next time", "Q5", "a 12 month term"]) {
  test(`"${line}" holds no date`, () => {
    assert.deepEqual(worked(line, "2026-12-15"), []);
  });
}

test("a date is found by its own words only, whatever surrounds it", () => {
  const date = one('<b>by Friday</b> =HYPERLINK("x")', "2026-12-15");
  assert.equal(date.text, "by Friday");
  assert.equal(date.index, 3);
});

test("values of the wrong kind hold no dates and do not throw", () => {
  for (const value of [null, undefined, 42, {}, []]) assert.deepEqual(Dates.find(value), []);
});

test("a long line of digits and month names is read without delay", () => {
  const started = Date.now();
  Dates.find("March ".repeat(20000));
  Dates.find("1 ".repeat(50000));
  Dates.find("in in in ".repeat(20000));
  assert.ok(Date.now() - started < 3000);
});

test("the module never asks the clock for today's date", () => {
  const code = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "dates.js"), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /Date\.now|new Date\(\)|performance/);
  assert.equal(code.match(/new Date\(/g).length, 1);
});

// ---- End of day with a day after it, and the day after tomorrow ----

for (const [line, text, label] of [
  ["I'll send it by end of day Friday.", "end of day Friday", "2026-12-18"],
  ["by end of the day Friday", "end of the day Friday", "2026-12-18"],
  ["by end of day on Friday", "end of day on Friday", "2026-12-18"],
  ["by end of day next Friday", "end of day next Friday", "2026-12-25"],
  ["by end of day this Thursday", "end of day this Thursday", "2026-12-17"],
  ["by end of day, Monday", "end of day, Monday", "2026-12-21"],
  ["by end of day tomorrow", "end of day tomorrow", "2026-12-16"],
  ["by end of day the day after tomorrow", "end of day the day after tomorrow", "2026-12-17"],
  ["by end of day today", "end of day today", "2026-12-15"],
  ["by end of day March 3", "end of day March 3", "2027-03-03"],
  ["by end of day on the 20th", "end of day on the 20th", "2026-12-20"],
  ["by end of day 2027-01-04", "end of day 2027-01-04", "2027-01-04"],
  ["by Friday end of day", "by Friday end of day", "2026-12-18"],
  ["tomorrow, by end of day", "tomorrow, by end of day", "2026-12-16"],
  ["by end of day", "end of day", "2026-12-15"],
  ["by the end of the day.", "end of the day", "2026-12-15"],
]) {
  test(`"${line}" is ${label}`, () => {
    const date = one(line, "2026-12-15");
    assert.equal(date.text, text);
    assert.equal(date.label, label);
    assert.equal(date.iso, label);
  });
}

test("end of day stays the call date when the day after it belongs to something else", () => {
  assert.deepEqual(worked("Send it by end of day. Friday works for the demo.", "2026-12-15"), ["end of day = 2026-12-15"]);
  assert.deepEqual(worked("by end of day and then again on Friday", "2026-12-15"), ["end of day = 2026-12-15", "on Friday = 2026-12-18"]);
});

test("end of day with a weekday after it is shown as said when no call date is set", () => {
  assert.deepEqual(worked("by end of day Friday"), ["end of day Friday = "]);
});

for (const [line, label] of [
  ["the day after tomorrow", "2026-12-17"],
  ["I'll call you day after tomorrow.", "2026-12-17"],
  ["The Day After Tomorrow", "2026-12-17"],
  ["tomorrow", "2026-12-16"],
]) {
  test(`"${line}" is ${label}`, () => {
    assert.equal(one(line, "2026-12-15").label, label);
  });
}

test("the day after tomorrow crosses a month end and a year end", () => {
  assert.equal(one("the day after tomorrow", "2026-12-30").label, "2027-01-01");
  assert.equal(one("the day after tomorrow", "2028-02-28").label, "2028-03-01");
});

// ---- A month and a number that is not a day ----

for (const line of ["March 5,000 units", "we shipped March 12,500 units", "in April 2.5 million", "May 3,200", "June 30,000 was the target"]) {
  test(`"${line}" holds no date, since the number is not a day`, () => {
    assert.deepEqual(worked(line, "2026-12-15"), []);
  });
}

test("a month and a day followed by a comma and words is still a date", () => {
  assert.deepEqual(worked("On March 5, we go live. Then March 6, 2027, we review.", "2026-12-15"), ["March 5 = 2027-03-05", "March 6, 2027 = 2027-03-06"]);
  assert.deepEqual(worked("by March 5.", "2026-12-15"), ["March 5 = 2027-03-05"]);
});
