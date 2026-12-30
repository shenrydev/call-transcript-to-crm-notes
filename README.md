# Call Transcript to CRM Notes

[![Tests](https://github.com/shenrydev/call-transcript-to-crm-notes/actions/workflows/test.yml/badge.svg)](https://github.com/shenrydev/call-transcript-to-crm-notes/actions/workflows/test.yml)

Paste one sales call transcript and get CRM-ready notes with the same seven sections every time, with every next step quoted as it was said, with who said it and when.

It works only from the transcript you paste. It never fetches anything and never looks anything up.

It has two modes. The rules-only notes are the default: they are built entirely in your browser, need no key and make no network request. The AI notes are optional: with your own model API key, a model reads the turns you leave ticked and writes the judgement sections, and the page then checks every quote against the transcript.

A transcript holds other people's words. So nothing is stored, there is no share link, and the page says plainly what the optional step does: AI mode sends the text of the turns you leave ticked to the provider you pick.

No signup, no tracking.

**[Try the live demo](https://shenrydev.github.io/call-transcript-to-crm-notes/)**

More about the tool: https://seankhenry.com/tools/call-transcript-to-crm-notes

## Screenshot

[![AI notes for the built-in made-up call, built from a stand-in reply: a red box headed "Not found in the transcript" holding one next step with a made-up quote and one person who is not in the transcript, above a summary and two next steps whose quotes were found, each with its speaker and timestamp](screenshot.png)](https://shenrydev.github.io/call-transcript-to-crm-notes/)

The built-in example, a made-up call, at 1280 pixels wide. The AI notes shown were built from a stand-in reply written for this picture, with one made-up quote and one made-up person in it on purpose. No provider was called.

## What it does

- **Reads a pasted transcript into speaker turns:** plain text, lines such as `Speaker: text` or `[00:12:34] Speaker: text`, and WebVTT or SRT caption files pasted as text. Timestamps are kept when they are there, with AM or PM when the recorder writes a twelve-hour clock.
- **Seven fixed sections:** call summary, next steps, objections and concerns, people and roles, numbers that matter, suggested CRM field updates, and open questions.
- **Next steps as said:** each one is the line from the transcript, with its speaker, its timestamp, an owner and a due date if one was stated.
- **Dates worked out from the call date:** you set the date of the call, and "by Friday" or "in two weeks" becomes a day. The page never reads today's date.
- **A seller's side you can mark:** tick the speakers on your side, and objections are taken only from the other side.
- **Words you can edit:** the commitment words, the objection words and a list of names to look for, such as a competitor. The starting lists are examples to edit, not a standard.
- **Suggested CRM field updates:** a table of field, suggested value and supporting quote, for a short field list you can edit to match your own CRM.
- **Open questions:** questions that no one seemed to answer, found by a simple check that is labelled as one.
- **Talk time by speaker:** each speaker's turns, words, share of the words and longest turn, and their share of the time when the transcript has timestamps. Counted by fixed rules, with the method stated. It makes no judgement about what share is good.
- **Follow-up email draft:** a plain-text draft built by fixed rules from the next steps (owner, due date and the line as said) and the open questions, with placeholders for the greeting and the sign-off, and a button to copy it. No model-written text ever goes into the draft. The page never sends email: the draft is text to copy.
- **Copy as Markdown, download a .md file, download a CSV, or print:** the Markdown holds the notes, the talk time table and the email draft. The CSV holds the field updates, the next steps and the talk time table, and a cell that starts like a formula gets a leading apostrophe.
- **Optional AI notes with checked quotes:** a model must give a word-for-word quote for every next step, objection, number and field update. The page looks for each quote in the turns you sent. One that is not there is marked "Not found in the transcript" and shown apart.
- **No share link:** a transcript holds other people's words, so it is never put in an address.

## Use it

Open the [live demo](https://shenrydev.github.io/call-transcript-to-crm-notes/), or download this repo and open `index.html`. There is no build step and nothing to install.

1. Press "Load an example" to see finished notes for a made-up call, or paste your own transcript and set the date of the call.
2. Optionally tick the speakers on the seller's side, and edit the words and the CRM fields.
3. Read the notes. They update as you type.
4. Copy them as Markdown, download them, download the CSV, or print.
5. Read the follow-up email draft under the notes, press "Copy the email draft", paste it into your own mail program, fill in the two placeholders and check it before you send it.
6. Optionally, in the AI section: pick a provider, paste your key, untick any turn you do not want to send, press "Preview what will be sent", read the request, then press Send.

## How the rules-only notes are worked out

The rules-only notes are a word finder, not a reading of the call. Every line in them is a piece of the transcript that matched a fixed rule.

- **Turns:** a line that starts with a name and a colon starts a new turn. A name is one to four words that each start with a capital letter. A timestamp before or after the name is kept. In a caption file, each cue is a turn, and cues that follow each other from one named speaker are joined. With no names at all, each line is a turn.
- **Next steps:** a sentence is listed if it holds one of your commitment words at the start of a word, so "schedule" also finds "scheduled". The owner is whoever said the line.
- **Due dates:** a date said in the same sentence, worked out from the call date. "Friday" is the first Friday after the call date. "Next Friday" is the Friday of the week after the call's week. "End of the month" is the last day of the call's month. "In one month" from January 31 is the last day of February. "March 1" with no year is the first March 1 on or after the call date. "End of day" alone is the call date, and with a day beside it, as in "end of day Friday" or "end of day tomorrow", it is that day. "The day after tomorrow" is two days after the call date. A month followed by a large number, as in "March 5,000 units", is not read as a date.
- **Objections:** a sentence is listed if it holds one of your objection words and was not said by a speaker you marked as on the seller's side.
- **People:** the speakers, and two or three capitalized words next to a job title, such as "Name Surname, our CFO". A person mentioned with no title beside the name is not listed.
- **Numbers:** money, percentages and counts with a unit from a fixed list, such as "85 seats". A name is found only if you add it to the names to look for.
- **Open questions:** a question is listed when no one else replied within the next four turns, when the reply was only another question, or when the reply holds a put-off phrase such as "get back to you" or "not sure". It is a simple check, not a reading of the call.
- **CRM fields:** three have a rule. Next step is the commitment line with the earliest date the rules could work out, or the last commitment line when none has a date. Next step date is that line's date. Budget stated is the first amount of money in a sentence that holds the word budget. Every other field says "needs a model or a person".
- **Call summary:** this is judgement, so the rules never write it. The section says "needs a model or a person".
- **Talk time:** a word is a run of characters between spaces that holds a letter or a digit. A speaker's share of words is their words over all the words. With a timestamp on every turn, each turn runs from its own start to the start of the next turn, so a pause counts toward the turn before it, and the last turn has no end time and is left out of the time shares. Share of time is not shown when a turn has no timestamp or the timestamps do not run in order. Each share is rounded to one decimal place. Up to 12 speakers are listed by name.
- **Follow-up email draft:** fixed wording, plus each next step as "Owner, Due, Said on the call" and each open question as "Asked by", every one a line of the transcript. Nothing else is added.

What this means in practice:

- It misses anything worded in a way the rules do not expect.
- It quotes a sentence when a word is used in another sense. Read each one.
- The owner of a next step is whoever said the line, so "Can you send that over?" is listed under the person who asked.
- A weekday is always read as the next one after the call date, even when the speaker meant a past one.
- A line that starts with a capitalized word and a colon, such as "Note: call back", is read as a speaker.
- It reads English wording only.

The starting words:

```text
Commitment: i'll, i will, we'll, we will, let me, i can send, we can send, will send, send over, follow up, get back to you, set up, schedule, introduce, by monday, by tuesday, by wednesday, by thursday, by friday, by end of, by next, next week, tomorrow
Objection: concern, worried, worry, expensive, too much, too high, not sure, risk, problem, issue, can't, cannot, won't, don't have, hesitant, pushback, locked in, already have, already use, not a priority, too long
Names to look for: (starts empty)
```

The starting CRM fields:

```text
Next step
Next step date
Stage evidence
Decision process
Timeline
Budget stated
```

## The example

"Load an example" fills the page with a made-up discovery call between a made-up seller and a made-up buyer, Ostervane Outfitters. The companies, the people and the rival product named in it are invented.

It is 2,230 characters of text in 25 turns from 4 speakers, with a timestamp on every turn. The call date is set to 2026-12-15, a Tuesday, and two of the speakers are marked as on the seller's side.

The rules-only notes for it show:

| Part | What the rules find |
|---|---|
| Call summary | Needs a model or a person |
| Next steps | 5, of which 3 have a due date |
| Objections and concerns | 3, all from the buyer's side |
| People and roles | 5: the 4 speakers and 1 person named with a title |
| Numbers with units | 7 |
| Dates worked out from the call date | 6 |
| Names looked for | 1 |
| CRM fields filled by a rule | 3 of 6 |
| Open questions | 2 |
| Follow-up email draft | 5 next steps and 2 open questions, in 21 lines |

Talk time for the example, 286 words in 25 turns:

| Speaker | Turns | Words | Share of words | Share of time | Longest turn |
|---|---|---|---|---|---|
| Maren Solvik | 10 | 104 | 36.4% | 24.4% | 25 words, at 00:05:08 |
| Odette Farnsby | 10 | 131 | 45.8% | 56.0% | 24 words, at 00:00:38 |
| Kwame Lindqvist | 3 | 32 | 11.2% | 10.4% | 19 words, at 00:01:40 |
| Ibrahim Castellane | 2 | 19 | 6.6% | 9.2% | 12 words, at 00:02:05 |

The first line of the draft's next steps reads:

```text
1. Owner: Ibrahim Castellane. Due: 2026-12-18. Said on the call: "I'll send the integration guide and a sample export by Friday."
```

A test checks these figures against the example, so these tables cannot drift from the code.

## The AI notes

This part is optional and off until you press Send.

- **Your own key:** from Anthropic or OpenAI. The request goes straight from your browser to the provider. There is no server of ours in between.
- **What is sent:** the text of the turns you leave ticked, with their speaker names and timestamps, the call date, the names you marked as on the seller's side, your CRM field names, a fixed instruction and the model id. Nothing else. The call name and your word lists are not sent.
- **Leave turns out:** untick a turn, or give a range of turn numbers to leave out. A turn that is left out is not in the request.
- **A preview first:** the page shows the exact request body before anything is sent. Any change after that removes the preview, and Send needs a fresh one.
- **One request for a set of notes:** with a two minute limit. "Stop" drops it.
- **Structured output:** the model is asked for the seven sections in a fixed JSON shape. A reply in any other shape is not used.
- **Every next step, objection, number and field update needs a quote:** the page checks each quote against the turns you sent, ignoring only capitals, line breaks, extra spaces and the kind of quote mark or dash. A changed word fails. A quote must start and end on whole words, so "able to sign" is not found in "unable to sign". A quote under 8 characters is too short to check and fails. A person passes only if the name is in the transcript too, as whole words.
- **The speaker and timestamp shown are the real ones:** the page shows the turn the quote was found in, not what the model says about it.
- **A failed quote is never trusted silently:** it is shown apart, under "Not found in the transcript", on the page, in the Markdown and in print, and it is left out of the CSV.
- **The email draft stays rule-built:** with AI notes shown, the draft uses only next steps whose quotes were found, and writes each one as the line from the transcript, with the speaker of that line as the owner and a due date worked out by the date rules. No model-written text ever goes into the draft: not the model's wording, its owners, its due dates, its summary or its list of open questions, and never anything under "Not found in the transcript". The open questions in the draft are the ones the rules find in the turns you sent.
- **Talk time is counted, not written:** it comes from the whole transcript by fixed rules, in both modes.
- **The transcript is treated as data:** it is sent inside one marked block, and the instruction tells the model to ignore anything in it that looks like an instruction.
- **The reply is treated as untrusted:** it is cut at fixed lengths and placed on the page as plain text.
- **The model id is yours to set:** the page starts with an example default for each provider. Model names change, so type the one your key can use.

A checked quote proves the words are in the turns you sent. It does not prove the model's reading of them, its summary, its owner or due date for a step, or its field values. Treat the AI notes as a draft to check.

### About your key

- It is held in the page's memory only. It is never saved, never put in a link or a download, and it is gone when you reload or press "Forget key".
- Create a restricted key just for this, with a low spending limit and only the access it needs, and revoke it when you are done.
- The provider handles what you send under its own terms. It receives what the people on the call said. Check that you are allowed to send it, and leave out any turn you are not.

## Privacy

- No server, no database, no login, no cookies, no storage, no analytics.
- No third-party scripts, fonts or images.
- The rules-only notes make no network request at all.
- The page never fetches an address that appears in a transcript. A web address in a transcript is only ever text.
- There is no share link. Nothing you paste is ever put in the page's address.
- The page never sends email. The follow-up draft is text to copy. There is no send button and no mail link.
- The page reads no file. A transcript gets in by being pasted or typed.
- Reload the page and everything is gone.

## Limits

- Up to 200,000 characters and 2,000 turns. A longer transcript is cut at that length and the page says so.
- A call name of up to 80 characters, up to 40 words or short phrases in a list, and up to 12 CRM fields.
- At most 40 next steps and 30 objections are shown in the rules-only notes.
- At most 40 next steps and 20 open questions go into the email draft, and each line is cut at 300 characters.
- Talk time counts words and the gaps between turn starts. It does not know about people talking over each other, and a long pause counts toward the turn before it.
- The email draft is a starting point. In the rules-only notes a next step is any line with a commitment word, so the draft can list a line that is not a real commitment. Read it before you send it.
- One transcript at a time.
- It knows nothing that is not in the transcript. A transcript made by software can mishear a word or name the wrong speaker, and the notes will repeat it.
- English wording only. Dates written as 03/04/2027 are not read.
- A model can be wrong, can be steered by text in a transcript, and may answer differently each time.
- The AI notes cost whatever your provider charges for one request.
- No test in this project calls a real provider, so the two request formats are checked against stand-in replies only. If a provider changes its API, the AI notes may stop working until this is updated.

## Security

The rules-only notes cannot send your transcript anywhere, and the browser enforces that. The AI notes can reach two fixed hosts and nothing else, and only after you preview and press Send. Details, the list of attacks it defends against and how to verify it are in [SECURITY.md](SECURITY.md).

## Run the tests

Needs Node 20 or newer. No install step.

```bash
node --test
```

There are 911 tests. They run on Linux and Windows on every push. No test calls a real provider or uses a real key.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `transcript.js` | Reads pasted text into speaker turns: plain lines, timestamped lines, WebVTT and SRT. No DOM |
| `dates.js` | Finds dates and works out relative ones from the call date. Never reads the clock |
| `extract.js` | The rules: next steps, objections, people, numbers, open questions and the three CRM fields with a rule |
| `sample.js` | The made-up example call |
| `verify.js` | Checks that a quote is a piece of one turn |
| `notes.js` | Puts the seven sections together, for the rules-only notes and for the AI notes |
| `report.js` | Builds the Markdown and escapes every value |
| `csv.js` | Builds the CSV and neutralizes formula cells |
| `talk.js` | Counts each speaker's turns, words, share of words, share of time and longest turn |
| `followup.js` | Builds the follow-up email draft from fixed wording and lines of the transcript |
| `ai.js` | Builds the prompt and the request for each provider, and checks every reply. Makes no request |
| `net.js` | The only file that makes a request. Two fixed addresses, a time limit and Stop |
| `app.js` | Connects the page to all of the above |
| `guard.js` | Keeps the page hidden if another site tries to embed it |
| `style.css` | Styles, light and dark, and the print layout |
| `test/transcript.test.js` | Tests for the transcript reader, one format at a time |
| `test/dates.test.js` | Tests for the dates, with month ends, leap years and the turn of the year |
| `test/extract.test.js` | Tests for the rules |
| `test/sample.test.js` | Tests that the example gives the figures in this file |
| `test/verify.test.js` | Tests for the quote check |
| `test/notes.test.js` | Tests for the seven sections, with made-up quotes and hostile replies |
| `test/report.test.js` | Tests for the Markdown, with hostile input |
| `test/csv.test.js` | Tests for the CSV, with formula cells |
| `test/talk.test.js` | Tests for the talk time count, with and without timestamps |
| `test/followup.test.js` | Tests for the email draft, with made-up quotes and hostile text |
| `test/ai.test.js` | Tests for the prompt, the request for both providers, and replies that are hostile or malformed |
| `test/net.test.js` | Tests for the sender, with a stand-in for the browser's request function |
| `test/page.test.js` | A run of the page's own scripts against a stand-in page, with hostile transcripts and model replies |
| `test/security.test.js` | Tests that the security promises still hold |

## More free GTM tools

This is one of a series of open source GTM tools. Each one is free, has no signup, and keeps your data on your machine. Three of them can optionally send text you pick to a model provider, with your own key, and only when you turn that on.

| Tool | What it does | Code |
|---|---|---|
| [Speed-to-Lead Calculator](https://seankhenry.com/tools/speed-to-lead-calculator) | How fast your team answers new leads, and what the delay costs. Runs in the browser. | [Source](https://github.com/shenrydev/speed-to-lead-calculator) |
| [CRM Dedupe Auditor](https://seankhenry.com/tools/crm-dedupe-auditor) | Finds likely duplicate records in a CRM export and says why each pair matched. Runs in the browser. | [Source](https://github.com/shenrydev/crm-dedupe-auditor) |
| [Rev Share and Payout Calculator](https://seankhenry.com/tools/rev-share-payout-calculator) | Partner payouts, tiers, holds and statements from one file. Runs in the browser. | [Source](https://github.com/shenrydev/rev-share-payout-calculator) |
| [Dedupe CLI](https://seankhenry.com/tools/dedupe-cli) | Finds duplicate records in a CRM export from the command line, and writes a cleaned copy. | [Source](https://github.com/shenrydev/Dedupe-CLI) |
| [GTM Agent Skills](https://seankhenry.com/tools/gtm-agent-skills) | Skills that teach a coding agent common RevOps jobs. | [Source](https://github.com/shenrydev/gtm-agent-skills) |
| [GTM MCP Server](https://seankhenry.com/tools/gtm-mcp-server) | A read-only local MCP server with tools for CRM exports. | [Source](https://github.com/shenrydev/GTMMCPserver) |
| [RevOps Plugin for Claude Code](https://seankhenry.com/tools/revops-plugin) | The skills, an analyst agent and the server in one install. | [Source](https://github.com/shenrydev/RevOpspluginforClaudeCode) |
| [Awesome GTM Engineering](https://seankhenry.com/tools/awesome-gtm-engineering) | A curated list of open source GTM tools, with the license on every entry. | [Source](https://github.com/shenrydev/awesome-gtm-engineering) |
| [Agent Guardrail Starter](https://seankhenry.com/tools/agent-guardrail-starter) | A plan, limits, approval, a receipt and an undo between an automated agent and changes to your CRM records. | [Source](https://github.com/shenrydev/agent-guardrail-starter) |
| [GTM Systems Scorecard](https://seankhenry.com/tools/gtm-systems-scorecard) | Grades your go-to-market systems across six areas and ranks your own gaps. Runs in the browser. | [Source](https://github.com/shenrydev/GTM-Systems-Scorecard) |
| [Reverse Funnel Calculator](https://seankhenry.com/tools/reverse-funnel-calculator) | Works back from a revenue target to the deals, meetings and leads it takes, and the date each must exist by. Runs in the browser. | [Source](https://github.com/shenrydev/reverse-funnel-calculator) |
| [Pipeline Coverage Calculator](https://seankhenry.com/tools/pipeline-coverage-calculator) | Whether you have enough pipeline to hit the number, and how much more you need if you do not. Runs in the browser. | [Source](https://github.com/shenrydev/pipeline-coverage-calculator) |
| [ICP Account Scorer](https://seankhenry.com/tools/icp-account-scorer) | Scores every account in a CSV against your ideal customer profile, with a tier and the reasons. Runs in the browser. | [Source](https://github.com/shenrydev/ICP-account-scorer) |
| [Account Research Brief](https://seankhenry.com/tools/account-research-brief) | Turns text you paste about one account into a one-page brief with fixed sections and every signal quoted. Runs in the browser. | [Source](https://github.com/shenrydev/account-research-brief) |
| [Sales Capacity Planner](https://seankhenry.com/tools/sales-capacity-planner) | How many reps you need, hired by when, to hit the number, from your own quota, ramp, attrition and hiring plan. Runs in the browser. | [Source](https://github.com/shenrydev/sales-capacity-planner) |
| [CAC Payback and LTV Calculator](https://seankhenry.com/tools/cac-payback-ltv-calculator) | Works out customer acquisition cost, payback period and lifetime value from your own numbers, and shows which definition each one uses. Runs in the browser. | [Source](https://github.com/shenrydev/cac-payback-ltv-calculator) |

## Contributing

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). New rules, with a made-up line each should find, and clearer wording are welcome.

## License

[MIT](LICENSE). Built by [Sean Henry](https://seankhenry.com).
