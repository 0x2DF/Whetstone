# Whetstone: Plan

The order in which Whetstone is built, and what still needs your input. Requirements are in the [Overview](Whetstone%20Overview.md), technical detail in [Architecture](ARCHITECTURE.md) and screens in [Design](DESIGN.md).

## Phases

### Phase 1: Project setup

An empty but working project that you can open on your phone.

- Create the git repository and ignore secrets and build output.
- Set up the Angular app, the Express API and the code they share.
- Run Caddy, Postgres and the API in Docker on your PC.
- Install Caddy's certificate on a phone and reach the app over the home Wi-Fi.
- Write the setup steps in the README.

**Done when** your phone loads a test page from the PC over HTTPS without a warning.

### Phase 2: Database and API

Everything the app needs to store and serve, with no screens yet.

- Create the tables and give the app's database account its permissions.
- Add a command for creating, changing and removing users.
- Build sign-in and sign-out.
- Build list, add, edit, star and confirm-author for words and phrases.
- Build drawing a practice word and checking an answer.

**Done when** automated tests show that the app cannot change users or delete entries, duplicate words are rejected, and scores stay within their limits.

### Phase 3: Sign-in, menu and theme

- Sign-in screen.
- Collapsible menu with the overall score and sign-out.
- Empty Lexicon, Phraseology and Practice pages.
- The app's own theme and website icon.

**Done when** the menu behaves as described on phone and desktop and remembers its state.

### Phase 4: Lexicon and Phraseology views

- One entry at a time in shuffled order, with shuffle.
- Swipe on phones; arrow keys and clickable arrows on desktop.
- Search as you type with a highlighted suggestion list.
- Priority and hide filters, reveal, star and the unverified-author notice.

**Done when** search, swiping, filters and stars work on a phone, and one user's stars do not appear for another.

### Phase 5: Add and edit

- Forms for words and phrases, with messages for blank or duplicate entries.

**Done when** both work on a phone and the saved result shows without a reload.

### Phase 6: Practice

- A word's clues with the word hidden, check, result, next and score changes.

**Done when** tests show that answers are matched correctly and low-score words come up more often.

### Phase 7: Polish and deployment

- Test on real phones and check accessibility in the light and dark themes.
- Make the app come back by itself after the PC restarts.
- Nightly database backups with a copy kept off the PC.
- Finish the README.

**Done when** the app survives a restart, a backup restores and every user has used it on their own phone.

## Open items

Each item says what the plan assumes for now.

### Where an administrator deletes entries

Users cannot delete. The plan assumes you delete directly in the database, the same way users are managed, and the app has no delete button.

- *Alternative:* mark some users as administrators and show them a delete button. More convenient, but it adds an admin flag, extra permission checks and delete rights for the app's database account.

### Repeated answer checks

The check request accepts any word at any time, so a signed-in user could raise a score by sending a known answer again and again. The plan accepts this, because scores are private and there are no leaderboards.

- *Alternative:* remember the drawn word in the session, give it again until it is checked and accept one check for it. This would also stop a reload from skipping a word, which is possible now. It adds state to the practice flow.

### Two people changing the same entry

The edit form starts from the list loaded when the app opened, and saving replaces the whole entry. If someone else has edited it since, their change is lost without a word. The plan accepts this for a few users at home.

- *Alternative:* fetch the entry again when the form opens. It is a small change, and narrows the gap to the time the form is open.
- *Alternative:* give each entry a version and refuse a save made from an old one. Nothing is lost, but it adds a column and a way to settle the conflict.

### Look of the theme

The theme is built on Angular Material so that it does not look generic: ink and stone grey with a warm amber accent, like a blade on a stone, raised cards and a serif typeface for the word itself. The plan assumes you are happy with this once you have seen it on your phone. Colours are set in one file, so changing them is easy.

- *Alternative:* ship a chosen serif typeface with the app. It would look the same on every device, instead of Palatino on Windows and Noto Serif on Android, at the cost of a larger first download.

## Not in version 1

Social features, native apps, offline use, home screen installation, and self-service sign-up or password changes.
