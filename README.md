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
- **A rule for each field, saved as a template:** give any field its own words to look for, as in `Sign-off: sign off, approves`. That field is filled with the first line that holds one of the words, quoted as said, and marked "needs a model or a person" when none is found. The list and its words save to a small JSON file and load back, so a qualification checklist you define yourself is filled the same way on every call. No named framework is built in.
- **Deal timeline across calls:** save the notes of each call as a small JSON file, load several, and see the next steps with owners and due dates, the objections and the open questions in order of call date. A next step from an earlier call that no later call mentions is marked. Rules only, no model.
- **Open questions:** questions that no one seemed to answer, found by a simple check that is labelled as one.
- **Talk time by speaker:** each speaker's turns, words, share of the words and longest turn, and their share of the time when the transcript has timestamps. Counted by fixed rules, with the method stated. It makes no judgement about what share is good.
- **Follow-up email draft:** a plain-text draft built by fixed rules from the next steps (owner, due date and the line as said) and the open questions, with placeholders for the greeting and the sign-off, and a button to copy it. No model-written text ever goes into the draft. The page never sends email: the draft is text to copy.
- **Copy as Markdown, download a .md file, download a CSV, or print:** the Markdown holds the notes, the talk time table and the email draft. The CSV holds the field updates, the next steps and the talk time table, and a cell that starts like a formula gets a leading apostrophe. In the Markdown, an "@" before a letter or a digit is followed by an empty comment, so an email address or a handle cannot become a mention or a mail link where the notes are pasted.
- **Optional AI notes with checked quotes:** a model must give a word-for-word quote for every next step, objection, number and field update. The page looks for each quote in the turns you sent. One that is not there is marked "Not found in the transcript" and shown apart.
- **Masking before AI mode sends:** an option that replaces email addresses, phone numbers and any extra words you list with placeholders such as `[EMAIL 1]` in what is sent. The preview shows the masked text, because the preview is what is sent, and the placeholders are mapped back to the real text in the notes on the page. Names in running text are not detected: list the ones you want replaced.
- **No share link:** a transcript holds other people's words, so it is never put in an address.

## Use it

Open the [live demo](https://shenrydev.github.io/call-transcript-to-crm-notes/), or download this repo and open `index.html`. There is no build step and nothing to install.

1. Press "Load an example" to see finished notes for a made-up call, or paste your own transcript and set the date of the call.
2. Optionally tick the speakers on the seller's side, and edit the words and the CRM fields.
3. Read the notes. They update as you type.
4. Copy them as Markdown, download them, download the CSV, or print.
5. Read the follow-up email draft under the notes, press "Copy the email draft", paste it into your own mail program, fill in the two placeholders and check it before you send it.
6. Optionally, in the AI section: pick a provider, paste your key, untick any turn you do not want to send, tick masking and list any names to replace if you want that, press "Preview what will be sent", read the request, then press Send.
7. Optionally, to follow a deal across calls: set the date of the call, press "Download saved notes (.json)" after each call, and later pick those files in section 5 to see the timeline. "Load an example timeline" shows one made from three made-up calls.
8. Optionally, to keep a field list: add words after a field name, press "Download field template (.json)", and load that file next time.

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
- **A field with words of its own:** a line of the field list can be a name, a colon and up to 12 words or short phrases, with commas between them. That field is filled with the first sentence, from any speaker, that holds one of its words at the start of a word, in any capitals. The suggested value is that sentence as said, and the notes say how many lines hold one of the words. When none does, the field says "None of this field's words were found. Needs a model or a person." Words of its own replace the built-in rule for one of the three fields above. The words stay in the page: only the field names are sent in AI mode.
- **Call summary:** this is judgement, so the rules never write it. The section says "needs a model or a person".
- **Talk time:** a word is a run of characters between spaces that holds a letter or a digit. A speaker's share of words is their words over all the words. With a timestamp on every turn, each turn runs from its own start to the start of the next turn, so a pause counts toward the turn before it, and the last turn has no end time and is left out of the time shares. Share of time is not shown when a turn has no timestamp or the timestamps do not run in order. Each share is rounded to one decimal place. Up to 12 speakers are listed by name.
- **Follow-up email draft:** fixed wording, plus each next step as "Owner, Due, Said on the call" and each open question as "Asked by", every one a line of the transcript. Nothing else is added.
- **Deal timeline:** calls are put in order of call date, and two calls on one day keep the order they were loaded in. A next step's key words are its words of four letters or more, in small letters, without a final "s" and without a fixed list of common words such as "send", "week" and the days and months. The step counts as mentioned again when one later call holds two of its key words, or its only one, and the timeline names that call and the words. With no later call loaded, or no key word in the line, the step is not checked and says so. The same file loaded twice is used once.

What this means in practice:

- It misses anything worded in a way the rules do not expect.
- It quotes a sentence when a word is used in another sense. Read each one.
- The owner of a next step is whoever said the line, so "Can you send that over?" is listed under the person who asked.
- A weekday is always read as the next one after the call date, even when the speaker meant a past one.
- A line that starts with a capitalized word and a colon, such as "Note: call back", is read as a speaker.
- It reads English wording only.
- The timeline's check is on words, not meaning. It can miss a step that was talked about in other words, and it can count a step as mentioned when its words came up for another reason. A line that holds two commitments is one step, so it counts as mentioned when either part is.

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

### A field list with words of its own

This field list is made up for this page. It is not a standard and it is not built in. Typed into the field box with the example loaded, it gives:

```text
Money: budget, quote was
Sign-off: sign off, approves
Deadline: live by, contract ends
Rival: looking at
Champion: champion, sponsor
Next step
```

| Field | What the rules give |
|---|---|
| Money | "Their quote was $38,000 a year." (Odette Farnsby, 00:02:40, the first of 3 lines that hold one of its words) |
| Sign-off | "Who else needs to sign off?" (Maren Solvik, 00:03:35, the first of 2 lines that hold one of its words) |
| Deadline | "The current contract ends at the end of the month, but realistically we want to be live by March 1." (Odette Farnsby, 00:04:14) |
| Rival | "We are also looking at Dunmarrow." (Odette Farnsby, 00:02:40) |
| Champion | None of this field's words were found. Needs a model or a person. |
| Next step | "I will introduce you to Rosalind by email tomorrow." (Odette Farnsby, 00:05:30), by the built-in rule |

The Money row shows the limit of a word rule: the first line that holds one of the words is the rival's quote, not the buyer's budget, which is one of the other two lines. Read each one.

### The example timeline

"Load an example timeline" builds a timeline from the example call and two later made-up calls with the same made-up buyer, on 2026-12-22 and 2027-01-12. Each is read by the same rules with the starting lists.

```text
3 calls, from 2026-12-15 to 2027-01-12. 11 next steps, 5 objections and 3 open questions. 2 next steps from an earlier call are not mentioned in a later call, and 5 are mentioned again.
```

| Call | Next steps | Mentioned again | Not mentioned in a later call | Not checked |
|---|---|---|---|---|
| 2026-12-15 | 5 | 3 | 1 | 1, with no key word |
| 2026-12-22 | 4 | 2 | 1 | 1, with no key word |
| 2027-01-12 | 2 | 0 | 0 | 2, with no later call |

The two that are marked:

```text
"I will introduce you to Rosalind by email tomorrow." Not mentioned in any of the 2 later calls. Looked for: introduce, rosalind.
"I will send the list of depot managers by Friday." Not mentioned in the later call. Looked for: list, depot, manager.
```

The saved notes file of the example call is 2,825 characters and holds 71 distinct words.

A test checks these figures against the example, so these tables cannot drift from the code.

## The AI notes

This part is optional and off until you press Send.

- **Your own key:** from Anthropic or OpenAI. The request goes straight from your browser to the provider. There is no server of ours in between.
- **What is sent:** the text of the turns you leave ticked, with their speaker names and timestamps, the call date, the names you marked as on the seller's side, your CRM field names, a fixed instruction and the model id. Nothing else. The call name and your word lists are not sent.
- **Leave turns out:** untick a turn, or give a range of turn numbers to leave out. A turn that is left out is not in the request.
- **Masking, if you tick it:** each email address, each run of 7 or more digits written the way a phone number is, unless it is a date or one plain figure such as 1,200,000, and each word or phrase you list is replaced with a numbered placeholder, `[EMAIL 1]`, `[PHONE 1]` or `[WORD 1]`, in the turns, the speaker names, the seller names and the field names. The same text gets the same placeholder everywhere. The preview shows the masked body, and that body is what is sent. Quotes in the reply are checked against the masked turns, and then every placeholder in what the model wrote, in the quotes and in the email draft is put back to the real text, in the page only, so the notes, the Markdown and the CSV show the real text. The list of extra words and the map of placeholders are never sent. Masking is off until you tick it.
- **What masking does not do:** names in running text are not detected. A person, a company or a product named in a turn is sent as it stands unless you list it. An email address or a phone number written in an unusual way can be missed, and a run of digits that is not a phone number can be masked too. The limits below say exactly what is found. Read the preview before you send it.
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

A made-up check of masking, from this project's tests: four turns that hold 2 email addresses and 2 phone numbers, with 2 names listed. The preview says "2 email addresses, 2 phone numbers and 2 listed words or phrases were replaced with placeholders", and one turn of the body reads:

```text
Send it to [EMAIL 1], and copy [WORD 1] on [EMAIL 2].
```

A checked quote proves the words are in the turns you sent. It does not prove the model's reading of them, its summary, its owner or due date for a step, or its field values. Treat the AI notes as a draft to check.

### About your key

- It is held in the page's memory only. It is never saved, never put in a link or a download, and it is gone when you reload or press "Forget key".
- Create a restricted key just for this, with a low spending limit and only the access it needs, and revoke it when you are done.
- The provider handles what you send under its own terms. It receives what the people on the call said. Check that you are allowed to send it, and leave out any turn you are not.

## The two small files

Both are plain JSON with a format name and a version, written with one space of indent. A file is refused whole if it is not JSON, has another format name, has a part that is not listed here, or has a value that is too long, of the wrong kind or holds an invisible character. A file from a newer version is refused and says so.

A saved notes file, `call-transcript-to-crm-notes-saved.json`:

```json
{
 "format": "call-transcript-to-crm-notes saved notes",
 "version": 1,
 "title": "A call name, up to 80 characters",
 "callDate": "2026-12-15",
 "steps": [{ "quote": "The line as said", "owner": "Who said it", "due": "2026-12-18", "said": "by Friday", "time": "00:02:05" }],
 "objections": [{ "quote": "The line as said", "speaker": "Who said it", "time": "00:01:40" }],
 "questions": [{ "quote": "The question as asked", "speaker": "Who asked", "time": "00:03:52", "reason": "The reply put the answer off." }],
 "words": ["call", "distinct", "sorted", "words"]
}
```

The word list is how a later call is checked for a mention without keeping the transcript. It is the distinct key words of the call in alphabetical order, so it does not hold what was said in order.

A field template, `call-transcript-to-crm-notes-fields.json`:

```json
{
 "format": "call-transcript-to-crm-notes field template",
 "version": 1,
 "fields": [{ "name": "Sign-off", "words": ["sign off", "approves"] }, { "name": "Next step", "words": [] }]
}
```

## Privacy

- No server, no database, no login, no cookies, no storage, no analytics.
- No third-party scripts, fonts or images.
- The rules-only notes make no network request at all.
- The page never fetches an address that appears in a transcript. A web address in a transcript is only ever text.
- There is no share link. Nothing you paste is ever put in the page's address.
- The page never sends email. The follow-up draft is text to copy. There is no send button and no mail link.
- The page reads a file only when you pick one, and only two kinds, both made by this page: a saved notes file and a field template. Each is checked part by part, and a file with anything unexpected in it is not used. A file's name is never read. A transcript gets in by being pasted or typed.
- A saved notes file and a field template are downloads you ask for. A saved notes file holds quotes from the call, so keep it as carefully as the transcript. The page itself still stores nothing.
- Reload the page and everything is gone.

## Limits

- Up to 200,000 characters and 2,000 turns. A longer transcript is cut at that length and the page says so. A speaker line with no words after it is not a turn and does not count toward the 2,000.
- A speaker name is at most 60 characters. A longer one is not cut and is not read as a name: in a cue file the turn has no speaker, and in other transcripts the line is read as text. Characters with no width, such as a zero-width space, are taken out of the transcript when it is read.
- A call name of up to 80 characters, up to 40 words or short phrases in a list, and up to 12 CRM fields.
- At most 40 next steps and 30 objections are shown in the rules-only notes.
- At most 40 next steps and 20 open questions go into the email draft, and each line is cut at 300 characters.
- Talk time counts words and the gaps between turn starts. It does not know about people talking over each other, and a long pause counts toward the turn before it.
- The email draft is a starting point. In the rules-only notes a next step is any line with a commitment word, so the draft can list a line that is not a real commitment. Read it before you send it.
- The notes are for one transcript at a time. The timeline holds up to 20 different calls, each from a saved notes file of up to 300,000 characters. A file that repeats a call already held, or that is refused, takes none of the 20 places. When you pick more files than there is room for, files are read in order until the timeline is full and the rest are not read. The page then says how many files were picked, how many were used, which were not used and why (as "File 3", never by name), how many were the same as another, and how many were left out.
- A saved notes file always holds what the rules found, never AI notes. It needs the date of the call, and it holds at most the first 4,000 distinct words of a call.
- Up to 12 words or short phrases for a field, and up to 40 extra words to mask, each 2 to 60 characters. One request may have at most 500 different things replaced.
- Masking finds an email address whatever its length, as long as the part after the @ has a dot in it. The part before the @ is taken back to the nearest white space, bracket, double quote, comma, semicolon, colon, backslash or other @. So every mark an address may hold there is masked with it, an apostrophe, a slash, an equals sign or an exclamation mark included, as in `mary.o'brien@acme.example`, and so are letters and digits of any script, with or without accents. The part after the @ may hold letters, digits, hyphens and underscores. This can take in a word written right against the address with no space, which is the safe mistake.
- Masking hides every run of the digits 0 to 9 that holds 7 or more digits, however long it is, with spaces, brackets, dots, slashes, a plus sign, hyphens, dashes or commas between the digits. A phone number is such a run, and so is a card or an account number, which gets a `[PHONE 1]` placeholder like any other and is counted with the phone numbers. A comma with a space beside it ends a run. A comma with no space does not. What stands right before a run does not save it: `Tel415-555-0134`, `x4155550134` and a run right after an @ are masked from the first digit.
- A run is masked whole or not at all. A day with a four-digit year from 1900 to 2099 first or last and a real month and day, such as 2026-12-18, 18.12.2026 or 12/18/2026, in brackets or not, stays and divides the run it stands in. Any other run of that shape is masked, so 0171-23-4567 is. Between dates, a stretch stays only when the whole of it is one of four plain figures: digits in groups of three with commas, with or without a decimal part, such as 1,200,000 or 1,250,000.50; an amount with a currency sign right before its first digit, such as $1250000, with any currency sign; a share with a percent sign right after its last digit, such as 12345678%; or digits, one dot and one or two digits more, such as 1250000.50. One step away from these is masked whole: 1,200,0000, `$ 1250000` with a space, `12345678 %` with a space, 1250000.505, 555.0142 and £415 555 0134. Fewer than 7 digits are never masked, so a short identifier such as A123456 stays, and A1234567 is masked from its first digit.
- A run is taken apart at its spaces and commas. Two phone numbers side by side are masked whether they are written with hyphens, with spaces only or with a comma between them, as in 415 555 0134 415 555 0199 or 415-555-0134,415-555-0199, and so is a card number written 1234 5678 9012 3456. Numbers side by side get a placeholder each where one can be told from the next, and one placeholder for the lot where it cannot. A bracket is never left without its pair by a placeholder.
- A number broken over two or more turns, as when it is typed across lines, is masked in each of them: the digits and marks that end one turn are read together with those that begin the next, as if one space stood between them. So a turn that ends in a year, followed by a turn that begins with a count, can have both masked.
- What masking does not hide: names in running text unless you list them, digits that are not 0 to 9 such as full-width digits, short numbers, meaning fewer than 7 digits between dates in one run, and an email address or a listed phrase that is broken across two turns.
- A listed word is found as a whole word in any capitals, with any kind of apostrophe, hyphen or dash, with an accent typed as one character or as two, in full-width letters, and with a character that shows nothing inside it: a soft hyphen, a joiner, a direction mark, a variation selector, a tag character or a filler. The same characters inside an address or a number do not hide it either. In text written without spaces between words (Chinese, Japanese, Korean, Thai, Lao, Khmer and Myanmar) a listed word is found wherever it stands, and a listed word in another script is found right against such a character, as Acme is in `Acme社`. In those scripts a listed word can so be masked inside a longer word. Masking does not detect names.
- After a masked request, the placeholders are put back in what the model wrote, in the quotes and in the email draft. The call name you typed is never masked and is shown as you typed it, even if it looks like a placeholder. The email draft is the same with masking on and off, also when a seller's name is one of the words you list.
- With masking on, a transcript over the 200,000 character cap loses the end of its last turn before it is sent: the last word, any digits left at the end, and any words that begin a listed phrase. The preview says how many characters were left out.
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

There are 1425 tests. They run on Linux and Windows on every push. No test calls a real provider or uses a real key.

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
| `timeline.js` | Writes and checks the saved notes file, and builds the deal timeline from several of them |
| `template.js` | Writes and checks the field template file |
| `mask.js` | Replaces email addresses, phone numbers and listed words with placeholders before AI mode sends, and puts them back in the notes |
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
| `test/timeline.test.js` | Tests for the saved notes file and the timeline, with malformed and hostile files |
| `test/template.test.js` | Tests for the field template, with malformed and hostile files |
| `test/mask.test.js` | Tests for masking: what is replaced, what is not, and that the request holds none of the real text |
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
| [Sales Commission Calculator](https://seankhenry.com/tools/sales-commission-calculator) | What each rep is paid on a set of closed deals under a tiered plan, with quota, tiers, a cap and a draw, and the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/sales-commission-calculator) |
| [Discount Impact Calculator](https://seankhenry.com/tools/discount-impact-calculator) | What a discount does to margin per deal and how many more deals it takes to make the same total margin, with the working shown line by line. Runs in the browser. | [Source](https://github.com/shenrydev/discount-impact-calculator) |
| [Outbound Math Calculator](https://seankhenry.com/tools/outbound-math-calculator) | How many accounts, contacts, replies and touches it takes to hold the meetings you need, from your own rates, with a check against the team's time. Runs in the browser. | [Source](https://github.com/shenrydev/outbound-math-calculator) |

## Contributing

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). New rules, with a made-up line each should find, and clearer wording are welcome.

## License

[MIT](LICENSE). Built by [Sean Henry](https://seankhenry.com).
