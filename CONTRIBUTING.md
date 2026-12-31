# Contributing to Call Transcript to CRM Notes

Thanks for wanting to help. Small, focused changes are the easiest to review.

## Before you start

- For a bug, open an issue with the steps to see it. For a new feature or a new kind of rule, open an issue first so we can agree on the shape before you write code.
- For a security problem, do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Where things live

- Pasted text is read into speaker turns in `transcript.js`, and dates are found and worked out in `dates.js`. Neither has DOM or network code.
- The rules that find next steps, objections, people, numbers and open questions are in `extract.js`, and `test/extract.test.js` covers it.
- The seven sections of the notes are put together in `notes.js`, and the quote check is in `verify.js`.
- The text sent to a model, the request bodies and the check on every reply are in `ai.js`. It makes no request itself.
- `net.js` is the only file allowed to make a request, and only to the two fixed provider addresses. A test fails if any other file does.
- The Markdown output is in `report.js`, and the CSV is in `csv.js`.
- The talk time count is in `talk.js`, and the follow-up email draft is in `followup.js`. Neither has DOM or network code, and neither is given a model's reply.
- The saved notes file and the deal timeline are in `timeline.js`, the field template file is in `template.js`, and masking is in `mask.js`. None has DOM or network code, and none is given a model's reply or a key.
- The example call and the two later calls for the example timeline are in `sample.js`. They are made up.

## Rules for a change

- No dependencies. The project has none, and a test fails if one is added.
- The tool works only from the pasted transcript. It never fetches anything and never looks anything up. That is a promise to the people who use it.
- The rules-only notes make no request of any kind, and they never write a judgement. A section the rules cannot fill says it needs a model or a person.
- A quote from a model is never shown as found unless `verify.js` finds it in the turns that were sent. Do not loosen the check.
- No new address may be added to the content security policy or to `net.js` without an issue that agrees it first.
- An API key is never stored, logged, shown, put in a link or put in a download. Tests in `test/security.test.js` pin this. Do not loosen them.
- A transcript is never put in a link or in storage. There is no share link, on purpose.
- The page never sends email, and no mail link is ever built. The follow-up draft is text to copy.
- No text a model wrote goes into the follow-up draft. Every line of it is fixed wording or a line of the transcript.
- The talk time table states counts. It never says what share is good.
- A file is read only when it is picked in one of the two file fields, and its text goes to the one module that checks it. A file is refused whole unless every part matches the fixed shape. Do not loosen the check, and do not read a file's name.
- A saved notes file holds what the rules found, never a model's words. The timeline uses no model.
- With masking on, the preview and the request are built from the same masked values. Never build one from anything else, and never send the map of placeholders.
- No named qualification framework is built in. The field list and its words are the user's own.
- Every cell of the CSV goes through the one function that neutralizes a formula.
- The page never reads the clock. A date is worked out from the call date alone, so a test gives the same answer on any day.
- The page must keep working from a plain file with no build step.
- Every change in behavior comes with a test.
- Sample data is made up. Never commit a real transcript, text about a real company or a real person, or a key.
- Plain words in text people read. No em dashes. No statistics or benchmarks stated as fact.

## Run the tests

```bash
npm test
```

There is no install step. The tests make no network request and need no key.

## Send the change

1. Fork the repository and make a branch.
2. Make the change with its test.
3. Run the tests.
4. Open a pull request that says what changed and why.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
