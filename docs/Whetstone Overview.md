# Whetstone: Overview

Dec 8, 2026 · @pares

## Summary

Whetstone is a mobile-friendly web app for sharpening a personal collection of words, phrases and quotes: browse it, star favourites and drill the words until they stick. Several users can sign in, each with their own starred entries and scores. Users add and edit words and phrases in the app; only the database administrator deletes them.

The app has three views: **Lexicon** (words), **Phraseology** (phrases and quotes) and **Practice**. Lexicon and Phraseology show one entry at a time, in an order shuffled at app start, with live search and display filters. Practice hides a word and asks the user to type it; lower-scored words come up more often.

## Goals and non-goals

**Goals**

- Let each user browse and star a shared collection, and practice its words, on a phone or a desktop.
- Track a score per user per word, plus one overall score per user.
- Show weaker words more often in Practice.
- Allow adding and editing words and phrases in the app.

**Non-goals (version 1)**

- Importing or bulk loading data from inside the app; that is a separate script.
- Social features, sharing or leaderboards between users.
- Native mobile apps; the web app only needs to be responsive.

## Users and accounts

Each user has an email, a password and an overall score, which is kept in its own table (see Database permissions). Passwords are stored only as salted hashes. Sign-in is required for every view.

The collection itself is shared: every user sees the same words and phrases. Stars and scores are private to each user, so one user's star or practice result never changes another user's view.

Users are created, changed and deleted by the database administrator only. The app has no sign-up or user management screen, and only the database administrator has write permission on the users table. The app never writes to it.

## Data model

Six tables hold the data. Entries are shared; per-user state sits in a separate table so each user keeps their own star and score.

| Table | Fields | Notes |
| --- | --- | --- |
| users | id, email (unique), password\_hash | Written only by the database administrator; the app reads it to sign users in |
| words | id, word (unique), definition, examples, synonyms | Every field except synonyms is required and non-empty; the API rejects blanks and returns an error for a duplicate word |
| phrases | id, type (phrase or quote), author, phrase, interpretation, unverified\_author | Phrases and quotes share one shape; type separates them; phrase text is unique; author may be empty; interpretation is required; unverified\_author (true or false) marks an author suggested by the ingestion script and not yet confirmed |
| user\_entry\_stats | user\_id, word\_id, phrase\_id, starred, score, last\_practiced | One row per user and entry, created on first interaction; exactly one of word\_id and phrase\_id is set, and deleting that entry deletes the row; missing row means score 0, not starred; score stays between 0 and 100; score and last\_practiced apply to words only |
| user\_scores | user\_id, total\_score | One row per user; missing row means 0; written by the app after each Practice check; stays between 0 and 2,147,483,647 |
| session | sid, sess, expire | One row per signed-in browser; removing it ends that session |

Synonyms are stored separated by a semicolon, and examples one per line. The add and edit endpoints accept synonyms separated by a comma or a semicolon and examples as a list or one per line, then trim them, drop blanks and duplicates and save them in that one format, so every client gets the same clean data. Examples are never split on commas or semicolons, because both appear inside single example sentences.

## Database permissions

The overall score needs a writer, so it does not live in the users table. Keeping it there would force the app to hold write access to users, which only the database administrator should have. It sits in user\_scores instead, so the app never writes to users.

| Role | users | user\_scores | user\_entry\_stats | words, phrases | session |
| --- | --- | --- | --- | --- | --- |
| Database administrator | read, write | read, write | read, write | read, write | read, write |
| App service account | read only | read, write | read, write | read, add, edit; no delete | read, write |

The app connects with one service account rather than as each user. The API checks that a user only changes their own stars and scores, and each score change is one clamped update (see Scoring and selection).

## Navigation and layout

A collapsible left menu lists the three views: Lexicon, Phraseology and Practice. It also holds the signed-in user's overall score and a sign-out link.

- **Desktop:** the menu is open by default and collapses to an icon strip.
- **Mobile:** the menu is closed by default, opens as an overlay from a menu button and closes after a choice.
- Content is a single column on small screens, with touch-sized buttons for star, reveal, edit and check.
- The menu state is remembered per browser.

## Lexicon and Phraseology views

Both views show one entry at a time, in an order shuffled when the app starts. Each word is shown with the user's score for it. Words show the word, definition, examples and synonyms. Phrases show the author (Unknown when empty), phrase and interpretation or context; quotes appear in the same view, marked by type. A Shuffle button in each view reshuffles the order on demand. Wherever an author is shown, an entry with unverified\_author set also shows a notice such as "Author unverified". Any user can confirm the author, which clears the flag, or edit it.

- **Move:** swipe on a phone; use the arrow keys or click on a desktop.
- **Search:** a box at the top searches as you type, on the client. In Lexicon, it matches the word, definition and synonyms, and suggestions are listed in that order. In Phraseology, matches on the phrase come first, then author and interpretation. In the suggestion list the typed letters are highlighted and the rest of the text is greyed; the definition preview is shortened to fit the screen. Choosing a suggestion shows that entry. Search covers unstarred entries too.
- **Filters:** priority only (starred entries), hide definition (or interpretation), and hide word (or phrase). A hidden word or phrase is also masked wherever it appears in the other fields. Each view remembers its filters per browser.
- **Position:** each view shows where the entry on screen sits, such as "12 of 571".
- **Reveal:** when a hide filter is on, the hidden field has a toggle to reveal and hide it again per entry.
- **Pronounce:** in Lexicon, a button beside the word reads it aloud. It is not offered while the word is hidden, and not in Practice.
- **Star:** marks or unmarks an entry as a priority for the signed-in user.
- **Manage:** any signed-in user can add or edit words and phrases. Only the database administrator can delete them, which removes every user's star and score for that entry.

## Practice view

Practice covers words only. It uses the same layout as the Lexicon view, but the word is always hidden, with no reveal button. The user sees the definition, examples and synonyms and types the word into an input, then presses Check.

- **Check:** compares the input with the stored word, then raises the user's score on that word and their overall score on a correct answer, or lowers both on a wrong one. After a wrong answer, the correct word is shown. Checking an empty input is a wrong answer.
- **Next:** Practice only moves forward, after Check. There is no skip and no going back.
- **Selection:** words with lower scores are drawn more often; see the next section. The draw is random, so neither the Shuffle button nor the shuffle at app start affects it, and the same word can come up twice in a row.
- **Masking:** if any clue contains the hidden word, it is masked so it does not give the answer away.

## Scoring and selection

The score limits are fixed; the other numbers are proposed defaults that can be tuned.

- **Word score:** starts at 0; +1 for a correct answer, −1 for a wrong one, kept between 0 and 100.
- **Overall score:** separate from word scores. It gains 1 for every correct answer and loses 1 for every wrong one, even when the word score is already at its limit (a correct answer on a word at 100 still adds 1). It is kept between 0 and 2,147,483,647 (the largest 32-bit signed integer). Every score change is one clamped database update backed by CHECK constraints, so a score cannot overflow or drop below its floor.
- **Selection weight:** 1 / (1 + word score), so a new or missed word is drawn most often and a well-known one rarely. Stars do not affect selection; they only drive the priority filter in the Lexicon and Phraseology views.
- **Matching:** an answer is correct only on an exact match after ignoring case, spaces, accents and punctuation. There is no typo tolerance.

## Technology and hosting

A responsive single-page front end in Angular, a small API in Express (TypeScript) and a PostgreSQL database. Server-side sessions handle sign-in. The API is the only way to read or write words and phrases, which also lets the separate ingestion script use it.

The app runs on a PC and is used on the home Wi-Fi only, over HTTPS provided by Caddy with its own certificate. Each phone or computer installs that certificate once, then needs only a browser.

Build phases and open items are in the [Plan](PLAN.md).

## Separate deliverable: CSV ingestion scripts

Standalone scripts, delivered separately from the web app and not a feature of it, turn a spreadsheet of existing entries into reviewed CSV files and load them. The load script takes one CSV file and uses the app's API to read and insert words or phrases. It can be run at any time with any of the three files below. It signs in with a normal user account.

| File | Columns | Loads into |
| --- | --- | --- |
| Words | Word, Definition, Examples, Synonyms | words |
| Phrases and sayings | Author, Phrase, Interpretation / Context | phrases, type = phrase |
| Quotes | Author, Phrase, Interpretation / Context | phrases, type = quote |

The load script only previews unless told to write. It reads existing entries first and skips ones already in the app, so a second run creates no duplicates, and it never changes or deletes an entry. A row without the word or phrase text is skipped. A row with a blank required field or an over-long value is reported as failed, not filled in. Synonyms may use a comma or a semicolon and examples are one per line; the script sends both as they are and the API normalizes them. It prints a count of rows inserted, skipped and failed.

The work is done in five steps. The lists are incomplete, and the API rejects a blank word, definition or examples, so blanks are filled before review.

1. **Analyze:** report what in the workbook breaks the rules, such as mixed delimiters, blank fields, a missing word, duplicates and stray quotes or encoding problems (see Sample workbook analysis). Nothing is changed.
2. **Pre-parse:** normalize delimiters, trim values, drop duplicates and write a review file with a source column.
3. **Fill:** for blank word fields, look each word up in the Free Dictionary API, then in Datamuse for missing synonyms, then use drafted values for what neither supplies. Every phrase and quote without an interpretation gets a drafted one. For phrases and quotes with no author, suggest an origin and set unverified\_author.
4. **Review:** the review file is checked and corrected by a person. Nothing unreviewed is inserted.
5. **Load:** sign in and insert through the API.

An author that cannot be confirmed stays empty and the app shows it as Unknown.

**Sources for missing values.** Definitions, examples and synonyms come first from the [Free Dictionary API](https://dictionaryapi.dev/), which needs no key and returns all three where it has them. Missing synonyms are then requested from [Datamuse](https://www.datamuse.com/api/). Datamuse requires an API key from 1 January 2027, limited to 100,000 requests per day per key, so the pre-parse script reads the key from an environment variable. Neither service reliably supplies examples for rare words, or interpretations for phrases and quotes, so those are drafted and shown in the review file. No value is inserted without review.

The Etymology and Context columns of the Vocab tab are ignored.

### Sample workbook analysis

The sample workbook has five tabs. The analyze step found these rule breaks.

| Tab | Rows | Maps to | Main problems |
| --- | --- | --- | --- |
| Vocab | 561 | words | 557 rows need at least one fill; definitions are blank in 205 rows, examples in 460 and synonyms in 449; only 4 rows are complete |
| Phrases & Sayings | 41 | phrases | 40 without an author, 37 without an interpretation |
| Quotes | 48 | quotes | 43 without an author, all 48 without an interpretation |
| Topics | 37 | words or phrases, decided per row | 12 without a description; mixed content |
| Facts | 2 | words | term and meaning share one cell; stored as two words plus one phrase for the pair |

**Vocab**

- Examples are not separated by a comma or semicolon. Seven rows hold two or three sentences glued together with no space, such as "woods.My boss". The split rule is a sentence boundary, because 19 examples contain commas and 1 a semicolon inside a single sentence.
- Synonyms use three styles: 74 single values, 32 comma lists and 6 semicolon lists, one without a space ("Genuine;Real"). There is a typo ("Frabnk") and mixed capitalization.
- Definitions use a semicolon between senses in 100 rows, so a semicolon cannot be normalized there. Three rows are glued (Fancy, Impetus, Inquire), and 82 are one or two words, which are really synonyms.
- Part-of-speech prefixes come in two styles, "(v)" in 6 rows and "adj." in 110, and are missing in 240. "Arise" is tagged as an adverb.
- The word cell "Arise;Arose;Arisen" holds three words. "Prima Facie" and "Faux pas" are multi-word entries, and "Bonafide" appears in Phrases as "Bona fide".

**Phrases and Quotes**

- The first phrase has a 708-character interpretation that glues a translation, an example and a spelling note together with no separators.
- Spelling errors: "Tear assunder", "Due dilligence", "Senaca" (Seneca), "indiferent". Two phrases are near-duplicates ("I'll reserve my judgement" and "Reserve my judgement").
- Spacing damage in quotes, such as "can'town" and "keepit", an annotation inside a quote ("(True: ...)"), a dialogue from fiction and a Spanish quote.
- Five quotes and one phrase have an author. The rest become unverified\_author candidates.

**Topics and Facts**

- Topics mixes concepts (Hanlon's razor), idioms (Crossing the rubicon), abbreviations (D. O. A.), bookmarks ("Neural network" with "3B1B video") and formulas glued to text (PI). The review file proposes word or phrase for each row.
- Facts has two filled rows, each a single cell in the form "term : meaning". Together they form a contrast pair, and the term "Resillience" is misspelled. Each row is stored as a word, and a phrase entry "Resistance vs Resilience", with an interpretation combining both meanings, keeps the pair.
