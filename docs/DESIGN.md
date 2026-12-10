# Whetstone: Design

Screens, interactions and states. Requirements are in the [Overview](Whetstone%20Overview.md) and technical detail in [Architecture](ARCHITECTURE.md).

## Principles

1. Phone first, one entry at a time, usable with one thumb.
2. The entry is the page; controls stay out of its way.
3. Never leak the answer: not through clues, autocorrect or layout.

## Theme

Angular Material and CDK supply the behaviour: the phone menu overlay, dialogs and focus handling. A custom theme supplies the look, so the app does not read as stock Material.

| Element | Direction |
| --- | --- |
| Colour | Ink and stone grey with one warm amber accent. Green and red mark only a Practice result |
| Type | Serif for the word or phrase, examples, headings, scores and the app's name, sans-serif for everything else; only fonts already on the device |
| Shape | The entry sits on a raised card with an amber line along its top, the "honed edge". Buttons, search and filters are rounded pills |
| Motion | Short and quiet: a new entry slides in from the side you moved towards, and a Practice word or result rises into place. None when the device asks for reduced motion |
| Modes | Light and dark follow the system setting |
| Icon | A website favicon, for now an armillary sphere drawn like an old engraving: black ink on parchment |

The amber is darker in light mode and brighter in dark mode, so that text stays readable in both.

## Routes

| Path | View |
| --- | --- |
| `/signin` | Sign in |
| `/lexicon` | Lexicon: words (default after sign-in) |
| `/phraseology` | Phraseology: phrases and quotes |
| `/practice` | Practice |

Every route but `/signin` needs a session. An expired session returns to sign-in, then back to the same view. Add and edit open as dialogs, full screen on phones.

## Layout

Breakpoint: 840px. Below it is the phone layout.

| | Desktop | Phone |
| --- | --- | --- |
| Menu | Open by default, collapses to an icon strip | Closed; opens as an overlay, closes after a choice |
| Content | Centred column, max about 640px | Full width, single column |
| Remembered | Open or collapsed, in `localStorage` | Always starts closed |

The menu starts with the icon and name of the app, then holds Lexicon, Phraseology, Practice, the overall score and Sign out. On a desktop it ends with a button that collapses or expands it. The icon strip shows the score in short form (12K), and names each icon on hover.

The phone menu opens with focus on the current view, and gives focus back to its button when it closes. A tap leaves no highlight behind on the button or the menu items: hover styles apply only where the device can hover, and focus is shown to keyboard users.

Each view has its name as a heading. On a phone the menu button sits beside it. In Lexicon and Phraseology an add button (＋) ends the heading row, and the entry on screen has an edit button (✎) beside its star.

"Lexicon" and "Phraseology" are the names shown on screen. Data, API and code use `words` and `phrases`. Single entries are still called words, phrases and quotes ("Add word", "No phrases yet").

### Lexicon, phone

```
+----------------------------------+
| ☰  Lexicon                   ＋  |
| [ Search...                    ] |
| ★ Priority  Hide def  Hide word  |
+----------------------------------+
|  Abhor ♪                  ★  ✎   |
|  Score 3                         |
|                                  |
|  v. To regard with horror.       |
|                                  |
|  Examples                        |
|  • I abhor traffic jams.         |
|                                  |
|  Synonyms                        |
|  detest · loathe                 |
+----------------------------------+
|      ‹       Shuffle       ›     |
|              12 of 571           |
+----------------------------------+
```

A word's score also shows as a bar out of 100. A word with no synonyms shows no Synonyms heading. The arrows and Shuffle stay at the bottom of the screen while a long entry scrolls.

### Lexicon, desktop

```
+-------------+------------------------------------------+
| Lexicon     |  Lexicon                             ＋  |
| Phraseology |  [ Search...                          ]  |
| Practice    |  (★ Priority) (Hide def) (Hide word)     |
|             |  Abhor ♪                           ★  ✎  |
| Score 42    |  Score 3                                 |
| Sign out    |  v. To regard with horror.   ...         |
| «           |            ‹      Shuffle      ›         |
+-------------+------------------------------------------+
```

### Phraseology

Same frame, without a score. Order: author, phrase, interpretation. A **Quote** chip marks quotes. An empty author reads "Unknown". An unverified author shows:

```
William Shakespeare   ⚠ Author unverified  [Confirm] [Edit]
```

### Practice, phone

```
+----------------------------------+     +----------------------------------+
| ☰  Practice                      |     |  ✗ Not quite                     |
|  Score 3                         |     |  You typed: abbhor               |
|                                  |     |  Answer:    Abhor                |
|  v. To regard with horror.       |     |                                  |
|  Examples                        |     |  Word score 2 · Total 41         |
|  • I _____ traffic jams.         |     |                                  |
|  Synonyms                        |     |                                  |
|  detest · loathe                 |     |                                  |
| [ Type the word...    ] [Check]  |     |            [ Next › ]            |
+----------------------------------+     +----------------------------------+
```

## Interactions

### Signing in and out

- Above the form is a banner of Raphael's *The School of Athens*, dimmed a little in dark mode and left out when the screen is very short, such as a phone on its side. It appears on this screen only, so that its colours never compete with an entry.
- Sign-in asks for email and password, and says when they are wrong, when there have been too many attempts or when the server cannot be reached.
- An eye button in the password box shows or hides what you typed.
- Someone already signed in skips the sign-in screen.
- If signing out fails, you stay signed in and a short message says so.

### Moving between entries

- Phone: swipe left for the next entry, right for the previous one.
- Desktop: `←` and `→`, or click the arrows. `s` stars and `/` goes to the search box. Keys are ignored while typing in a field. A line under the arrows names the keys.
- The arrows stay visible on phones, for people who cannot swipe and for screen readers.
- Swipes that start at the screen edge are left to the browser's back gesture.
- Moving wraps at both ends. Under Shuffle, the position ("12 of 571") counts the entries that pass the filters.
- Switching between views keeps your place. A reload shuffles again.
- Swipes are also ignored while the page is zoomed in.

### Pronunciation

- In Lexicon, a speaker button beside the word reads it aloud in American English. Pressing it again starts over.
- It is shown only with the word: hiding the word hides the button. Practice and Phraseology do not have it.
- A browser that cannot speak shows no button.

### Search

Search runs on the client and updates as you type, ignoring case and accents. Curly and straight quote marks match each other, because phone keyboards type the curly ones.

| View | Matches, in the order listed |
| --- | --- |
| Lexicon | word, then definition, then synonyms |
| Phraseology | phrase, then author, then interpretation |

Within each group, matches at the start of the text come first, then alphabetical order. An entry appears once, in its highest group. The list stops at 50 and asks you to keep typing.

Each suggestion has two lines: the word or phrase, and a preview. The typed letters are highlighted and the rest is greyed.

```
[ hor                                   ]
  Horde
  A large crowd of peop…
  Abhor
  v. To regard with horror.
```

- The preview is the definition (or interpretation), cut to one line to fit the screen.
- When the match is further along, the preview starts near it so the highlight stays visible.
- When the match is in a synonym or author, the preview shows that instead.
- Choosing a suggestion shows that entry, empties the box and closes the phone keyboard. `↑`, `↓`, `Enter` and `Esc` work on desktop.
- Search covers all entries, even with Priority only on.
- Suggestions show everything, even with a hide filter on: searching is a deliberate lookup. The entry that opens is still hidden.

### Filters and reveal

- Hide definition (or interpretation) and Hide word (or phrase) can both be on.
- A hidden field shows a **Reveal** button; revealing lasts until you leave the entry.
- While the word or phrase is hidden, it is also masked in every other field.
- Each view remembers its own filters in this browser.
- Turning Priority only on moves to a starred entry if the one on screen is not starred.
- An entry that is not starred, because you unstarred it or picked it from search, stays on screen and reads "Not starred" in place of the position. Moving on goes to the next starred entry.

### Confirming an author

Confirm acts at once, for every user, without asking first. The app cannot mark an author unverified again.

### Practice

- The input turns off autocorrect, autocapitalise, autocomplete and spellcheck. Otherwise a phone keyboard can suggest the answer.
- `Enter` checks; on the result, `Enter` goes to the next word.
- Next appears only after Check. There is no skip and no way back.
- Checking an empty input counts as wrong and shows the answer.
- Check is disabled while the request is in flight, so one answer cannot score twice. A held `Enter` neither checks the next word nor skips a result.
- A right answer shows ✓ Correct and the word as it is stored; "You typed" appears only after a wrong one.
- On a desktop the cursor starts in the box. On a phone it waits for a tap, so the keyboard does not cover the clues.
- Looking at another view and coming back shows the same word, with anything typed, or the same result. A reload or signing out draws afresh.
- The new scores show at once in the menu and in Lexicon.
- If a check cannot be sent, what you typed stays and a short message says so.
- Practice has no star or edit button: editing would show the word.

### Add and edit

| Entry | Fields |
| --- | --- |
| Word | Word, Definition, Examples (one per line), Synonyms (optional; comma or semicolon) |
| Phrase | Type, Author (optional), Phrase, Interpretation |

- Cancel and Save are at the top of the dialog, where a phone keyboard cannot cover them.
- Adding starts with the cursor in the first field. Editing does not, so no keyboard opens until you tap.
- A new entry is a phrase unless you choose Quote.
- Required fields show an inline message when blank, and over-long values say the limit.
- A duplicate shows "Already in the list" with a link to that entry.
- Cancelling with unsaved changes asks first, however you leave: Cancel, `Esc`, a click outside, the link to a duplicate or the phone's back button. Reloading or closing the tab brings up the browser's own warning, where the browser supports it.
- A saved entry is on screen at once. A new one takes the place after the entry you were on; under Priority only it reads "Not starred".
- Editing shows every field, including ones a hide filter is hiding.
- If saving fails, the dialog stays with what you typed.

## States

| Situation | What shows |
| --- | --- |
| Loading | Skeleton of the entry |
| No entries | "No words yet" and an Add word button |
| Priority only, nothing starred | "Nothing starred yet" and a button to turn the filter off |
| Search finds nothing | "No matches" |
| Practice with no words | "Add some words to practise" |
| Server unreachable | Banner with Retry |
| Star or score save fails | Revert the control and show a short message |
| Word cannot be played | "Could not play the word" |
| Entry no longer exists | "That entry was removed", then reload |

## Accessibility

- Touch targets at least 48px. Text contrast at least WCAG AA, including greyed suggestion text and the amber accent.
- Icon buttons have labels; Practice results are announced to screen readers and use an icon and words, not colour alone.
- Visible focus rings; dialogs trap and restore focus.
- Long interpretations scroll with the page, not inside a box.
