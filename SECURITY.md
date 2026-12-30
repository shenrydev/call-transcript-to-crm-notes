# Security

This tool has two modes, and they make different promises.

- **The rules-only notes** (the default) send nothing anywhere.
- **The AI notes** (optional): this mode sends the text of the turns you leave ticked to the model provider you choose, with a key you supply, and only after you preview the request and press Send.

In both modes the tool works only from the transcript you paste. It never fetches anything and never looks anything up.

A transcript holds other people's words. That is why nothing is stored, why there is no share link, and why the page says what AI mode sends before it sends it.

## What the rules-only notes do with your data

Nothing leaves your browser.

- There is no server, no database, no login, no cookies, no storage and no analytics.
- The page has no third-party scripts, fonts or images.
- The transcript, your settings and the notes live only in the open page. Reload the page and they are gone.
- A web address inside a transcript is only ever text. No code turns transcript text into an address, a link, an image or a request.
- The page never reads or writes its own address. There is no share link, so a transcript cannot end up in a link or in browser history.
- The page reads no file. There is no file field and no drop target.
- The page never reads the clock. Dates are worked out from the call date you set.
- The example is built into the page. Loading it makes no request.
- "Download .md" and "Download CSV" build a file and hand it to your browser to save on your device, each under one fixed name. It happens only when you press the button, and it makes no request.
- "Copy as Markdown" puts text on your clipboard when you press it, or shows it in a read-only box when the clipboard is not available. The page never reads your clipboard.
- The talk time table is counted in the page from the turns, by fixed rules. It sends nothing and uses no model.
- The follow-up email draft is built in the page from fixed wording and lines of the transcript. The page never sends email. There is no send button, no form and no mail link, and the policy sets `form-action 'none'`. The draft is shown in a read-only box, and "Copy the email draft" puts it on your clipboard the same way "Copy as Markdown" does. It is also part of the Markdown you copy or download, and it is not in the CSV.

## What the AI notes do with your data

- A content security policy in `index.html` sets `default-src 'none'` and `connect-src https://api.anthropic.com https://api.openai.com`. Those two hosts are the only places the page can connect to. The browser itself refuses every other address, including this project's author.
- The request goes straight from your browser to the provider you picked. There is no server of ours in between. We never receive your transcript or your key.
- One file, `net.js`, is the only file that makes a request. It can call two fixed addresses, written as constants: `https://api.anthropic.com/v1/messages` and `https://api.openai.com/v1/chat/completions`. Neither is built from anything typed, pasted or received.
- What is sent: the text of the turns you left ticked, with their speaker names and timestamps, the call date, the names you marked as on the seller's side (only those who speak in a turn that is sent), your CRM field names, a fixed instruction and the model id. A turn that is unticked or in a range you left out is not sent. The call name and your word lists are not sent.
- Before anything is sent, the page shows the host, how many turns are included and the exact request body. Any change after that removes the preview, and Send needs a fresh one.
- A set of notes is one request with a two minute limit. "Stop" drops it. A "slow down" reply is retried twice and then given up on.
- Requests carry no cookies, follow no redirects and send no referrer.

### How a reply is handled

- A reply must be JSON with the seven fixed parts, or it is not used. Anything else in it is dropped.
- Every piece of text from a reply is cut at a fixed length, stripped of control characters and placed on the page as plain text.
- Every next step, objection, number and field update must carry a quote. The page looks for each quote in the turns that were sent, ignoring only capitals, line breaks, extra spaces and the kind of quote mark or dash. A quote that is not there, or is under 8 characters, is flagged "Not found in the transcript" and shown apart from the checked items, on the page, in the Markdown and in print. It is left out of the CSV. A person whose name is not in the transcript is flagged the same way.
- The check is done by the page, not by the model. The speaker and the timestamp shown beside a quote are those of the turn the quote was really found in.
- A field update for a field that is not in your list is dropped.
- A quote must start and end on whole words. "able to sign this quarter" is not found in "We're unable to sign this quarter", and a name is not found inside a longer word.

### The email draft and the talk time table with AI notes

- No model-written text ever goes into the draft. The draft builder is handed the checked notes, the turns that were sent and the rule files. It is never handed the reply.
- It checks each next step's quote against the sent turns again, itself. For a quote that is found, it writes the sentence of the transcript that holds it, the speaker of that turn as the owner, and a due date worked out by the date rules from that sentence. It reads nothing else from the model's step: not its wording, its owner or its due date.
- Nothing under "Not found in the transcript" can reach the draft, because the builder never reads that box and a quote that is not found is skipped.
- The model's summary and its list of open questions are not used. The open questions in the draft are the ones the rules find in the turns that were sent.
- The talk time table is counted from the transcript as it stood when you pressed Preview. A reply cannot change it.

### Your key

- It is typed into a password field with `autocomplete="off"` and held in one JavaScript variable in the page's memory.
- It is never written to storage, a cookie, the address, a download, the Markdown, the CSV, the email draft, the console or any other part of the page.
- It is passed to one function, the request builder in `ai.js`, which puts it in one header: `x-api-key` for Anthropic, `authorization` for OpenAI. It is never in a request body or an address. The preview is built by a function that is not given the key.
- "Forget key" and "Clear everything" clear it. It is gone on reload.
- Error messages are fixed text. A provider's own error text, which could repeat part of a key, is never shown.
- **Create a restricted key just for this, with a low spending limit and only the access it needs, and revoke it when you are done.**

### What the provider sees

The provider receives what the people on the call said in the turns you chose to send, with their names, and handles it under its own terms and data retention settings. This tool has no say in that. Check that you are allowed to send it, read the provider's terms first, and leave out any turn you are not allowed to send.

## How to check this yourself

1. Open the page, then open your browser's developer tools and select the Network tab.
2. Load the example, edit the transcript, edit the words, copy the notes, copy the email draft and download both files. No requests appear.
3. In the AI section, preview a request. Still no requests. Press Send, and the only request is to the one provider host you picked.
4. In the Console tab, run `fetch("https://example.com")`. The browser refuses it and names the policy.
5. Read the source. It is fifteen small files: `index.html`, `guard.js`, `transcript.js`, `dates.js`, `extract.js`, `sample.js`, `verify.js`, `notes.js`, `report.js`, `csv.js`, `talk.js`, `followup.js`, `ai.js`, `net.js`, `app.js`. Search them for `fetch`: in code, it is in `net.js` alone.

You can also download the repo, turn off your internet connection, and open `index.html`. The rules-only notes work the same.

## What it defends against

| Attack | Defense |
|---|---|
| Your transcript being sent somewhere by the rules-only notes | No code in that mode makes a request, and a test runs the page and counts none. The policy would refuse any address but the two provider hosts. |
| The page fetching an address that appears in a transcript | No script builds an address, a link, an image or a request from text. The only link a script makes points at a file it just built for a download. Tests pin this. |
| Text being sent to a host other than the provider you picked | The policy's `connect-src` lists exactly two hosts. `net.js` looks the address up by a fixed name in a frozen list of two, and a test checks that no other file can make a request. |
| More of the call being sent than you expect | Only ticked turns are sent. The exact body is shown first, and a change after the preview cancels it. Tests run the page and check that an unticked turn, and every turn in a range left out, is not in the body. |
| Words in a transcript that try to instruct the model (prompt injection) | The turns are sent as JSON inside one marked block, with `<` and `>` escaped so the text cannot close the block, and the instruction tells the model to treat it as data and to ignore instructions inside it. This lowers the risk and does not remove it, so the reply is held to a fixed shape, every quote is checked by the page, and the notes are labelled as a draft to check. |
| A model that makes up a next step, a quote or a person | The page checks every quote and every name against the turns that were sent. One that is not found is flagged and shown apart, never among the checked items, and never in the CSV. |
| A model that passes off a piece of a longer word as a quote, such as "able to sign" from "unable to sign" | A quote, and a person's name, must start and end on whole words: the character on each side of the match must be the edge of the turn or something other than a letter or a digit, in any script. |
| A model that slips its own words, or a made-up step, into the follow-up email draft | The draft is built by fixed rules and is never handed the reply. It checks each quote itself and writes the line of the transcript, the speaker of that turn and a date from the date rules. It never reads the model's wording, owner, due date, summary or questions, and never reads the "Not found" box. Tests send replies whose every field is marked and check that none of it is in the draft. |
| Text in a transcript that tries to add a line, a recipient or a header to the email draft | Every line of the draft is one line of plain text: line breaks, control characters and direction marks become spaces, and each line is cut at a fixed length. The page has no recipient field and never sends anything, so there is no header to add to. |
| The page sending an email, or opening a mail program with the call's words in an address | The page has no send button, no form and no mail link. No script builds an address from text. The draft leaves the page only when you press copy, or inside the Markdown you copy or download. Tests pin this. |
| A model that names the wrong speaker or time for a quote | The page shows the speaker and timestamp of the turn the quote was found in. |
| A model reply that holds script, markup or a link | The reply must be JSON in the fixed shape, or it is not used. Text is cut at a fixed length, stripped of control characters, placed on the page as plain text and escaped in the Markdown. |
| A formula in a transcript or a reply that runs when the CSV is opened | Every cell goes through one function. Line breaks become spaces and the ends are trimmed, and a cell that then starts with `=`, `+`, `-` or `@` gets a leading apostrophe. Quote marks are doubled. |
| The key leaking through storage, a link, a download, the page or a log | It lives in one variable. Tests pin every line that uses it, check that no file uses storage, cookies or the console, and run the page to check the key is in no element, download or copied text. |
| The key leaking through an error message | `net.js` drops the text of every error and never reads a header back. `ai.js` answers with fixed messages and never repeats a provider's error text. |
| The key being used to inject a header | A key must be one line of 8 to 400 printable characters with no spaces, or no request is built. |
| A transcript leaking through a link | There is no share link, and no script reads or writes the page's address. A test fails if one does. |
| A typed word chosen to break the search, such as a pattern that never finishes | Words are limited to letters, digits and a few marks, and are escaped before they are used in a search, so each is matched as plain text. Their number and length are capped. |
| Script injection into the page from a transcript or a model | The page never builds HTML from text. Trusted Types is enforced, so browsers that support it refuse to let any script do so. |
| Running text as code | The policy blocks `eval` and similar. Inline scripts and inline styles are blocked too. |
| Markdown, markup or a link inside a transcript or a reply, copied in the notes | Every value goes through one escape function. Line breaks become spaces, so a value cannot start a heading, and a bare address is not turned into a link. |
| Very large input or a very large reply that freezes the page | A transcript is read up to 200,000 characters and 2,000 turns. A reply is cut at a fixed size before it is read. |
| Another site embedding the tool to trick you (clickjacking) | The page stays hidden unless it is the top-level page. |
| A download with a misleading name | Each of the two downloads has its own fixed file name. No typed text is used in either. |
| A compromised dependency | There are none. |
| Tracking or data left behind | No cookies, no storage, no analytics, and nothing written to the address. |

Tests in `test/security.test.js`, `test/page.test.js`, `test/verify.test.js`, `test/notes.test.js`, `test/csv.test.js`, `test/followup.test.js`, `test/talk.test.js`, `test/ai.test.js` and `test/net.test.js` check these on every change, so a later edit cannot quietly remove one. No test calls a real provider or uses a real key: the sender is tested with a stand-in for the browser's request function.

## Limits you should know

- This is a static page hosted on GitHub Pages. Whoever controls this repository controls what the demo serves, and a page you paste a key or a confidential transcript into can use them. If that matters to you, download the files, read them, and run your own copy.
- A key in a browser page can be read by that page's scripts and by browser extensions you have installed. That is why the advice is a restricted key with a low spending limit, revoked afterwards. The same extensions can read your transcript.
- A browser or a password manager may still offer to save the key field, even though the page asks it not to.
- The policy allows the two provider hosts, not just the two addresses. A policy set in a page cannot be narrower than that in every browser, so the single address for each host is fixed in `net.js` and pinned by tests.
- Marking the transcript as data lowers the chance that words in it steer the model. It cannot rule it out.
- The quote check proves that the quoted words are in a turn you sent. It does not prove that the model's wording of a step, its owner, its due date, its summary or its field values are right. A model can also quote real words out of context.
- The quote check ignores capitals, spacing and the kind of quote mark or dash. Two sentences that differ only in those ways count as the same.
- The request formats for the two providers are tested against stand-in replies, not against the live services.
- The frame protection relies on script, because GitHub Pages cannot send the response header that does this job natively. It fails closed: if scripts are disabled, the page stays hidden.
- The leading apostrophe in the CSV is a common guard, and spreadsheet programs differ. If you do not trust what was said on a call, open its CSV in a text editor first.
- The email draft is a draft. In the rules-only notes a next step is any line that holds a commitment word, and the owner is whoever said it, so the draft can list a line that is not a real commitment. The quote check proves a line was said, not that it is a next step. Read the draft before you send it from your own mail program.
- A downloaded file is an ordinary file on your device. It holds quotes from the call. Whoever you send it to can read them.
- Text on your clipboard can be read by whatever you paste it into.

## Supply chain

- Zero runtime dependencies and zero build step. What is in the repo is what runs.
- The test workflow pins its one GitHub Action to a commit and has read-only permissions. It uses no secrets.

## Reporting a problem

Open a private report from the repository's Security tab, under "Report a vulnerability". Please do not open a public issue for security problems.
