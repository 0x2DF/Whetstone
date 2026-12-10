# Whetstone: Architecture

How Whetstone is built. Requirements are in the [Overview](Whetstone%20Overview.md), screens and interactions in [Design](DESIGN.md) and build order in the [Plan](PLAN.md).

## Shape

```
phone / desktop browser on the home Wi-Fi
        |  HTTPS (port 9443)
        v
+-- Docker Compose on the Windows PC -----------+
|  caddy: HTTPS, the only service on the LAN    |
|    |                                          |
|  app:   Express (API + built Angular files)   |
|    |                                          |
|  db:    PostgreSQL                            |
+-----------------------------------------------+
```

One origin serves both the UI and the API, so there is no CORS configuration.

## Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Front end | Angular (current stable) | Standalone components and signals |
| Components | Angular Material and CDK | Menu, dialogs, focus handling |
| API | Express 5 on Node 26, TypeScript | Structure and validation are ours to enforce |
| Validation | Zod schemas in a shared package | The same schema types the client and checks the server |
| Data access | Kysely over `pg` | Stays close to SQL |
| Migrations | `node-pg-migrate` with `.sql` files | Roles and `CHECK` constraints are plain SQL |
| Database | PostgreSQL 18 | Database roles enforce the permissions |
| Tests | Vitest, Supertest, Playwright | One runner for web, API and shared code |
| Language | TypeScript 6.0 | The newest version Angular 22 accepts |

## Repository layout

```
apps/web/            Angular app
apps/api/            Express app
packages/shared/     Zod schemas, types, text normalising, masking
db/init/             creates the app's database account on first start
db/migrations/       SQL migrations, applied by the migrate service
docs/                documents, and the README's banner and screenshots
assets/              original pictures and spare icons; the app serves its own copies
.github/workflows/   checks run by GitHub
compose.yaml         the services
compose.dev.yaml     opens the database to this PC for development
Dockerfile           builds the app image
Caddyfile            HTTPS
```

npm workspaces tie the three TypeScript packages together. `packages/shared` has no Node or Angular imports, so both sides can use it.

## Data model

Six tables. Every `id` is `integer GENERATED ALWAYS AS IDENTITY`.

### users

| Column | Type | Rules |
| --- | --- | --- |
| id | integer | primary key |
| email | text | not null, unique on `lower(email)` |
| password_hash | text | not null, Argon2id |

### words

| Column | Type | Rules |
| --- | --- | --- |
| id | integer | primary key |
| word, definition, examples | text | not null, must contain a non-space character |
| synonyms | text | not null, default `''` |
| word_key | text | not null, unique; `matchKey(word)`, set by the API |

### phrases

| Column | Type | Rules |
| --- | --- | --- |
| id | integer | primary key |
| type | text | `phrase` or `quote` |
| author | text | not null, default `''` |
| phrase, interpretation | text | not null, must contain a non-space character |
| unverified_author | boolean | default false; true only when author is not empty |
| phrase_key | text | not null, unique across both types |

### user_entry_stats

| Column | Type | Rules |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | not null, references users, cascade |
| word_id | integer | references words, cascade |
| phrase_id | integer | references phrases, cascade |
| starred | boolean | default false |
| score | smallint | default 0, `CHECK (score BETWEEN 0 AND 100)` |
| last_practiced | timestamptz | null until first practice |

- `CHECK (num_nonnulls(word_id, phrase_id) = 1)`
- `UNIQUE (user_id, word_id)` and `UNIQUE (user_id, phrase_id)`
- `CHECK (word_id IS NOT NULL OR (score = 0 AND last_practiced IS NULL))`: only words are practised, so a phrase row holds just a star

Deleting an entry removes every user's star and score inside the database. A third entry kind would need a new column.

### user_scores

| Column | Type | Rules |
| --- | --- | --- |
| user_id | integer | primary key, references users, cascade |
| total_score | integer | default 0, `CHECK (total_score >= 0)`; the type caps it at 2,147,483,647 |

### session

The table used by `connect-pg-simple` (`sid`, `sess`, `expire`), created by a migration because the app role cannot create tables.

## Database roles

| Role | Used by | users | words, phrases | user_scores, user_entry_stats | session |
| --- | --- | --- | --- | --- | --- |
| `whetstone_admin` (owner) | migrations, user CLI, deleting entries | all | all | all | all |
| `whetstone_app` | the API | SELECT | SELECT, INSERT, UPDATE | SELECT, INSERT, UPDATE | SELECT, INSERT, UPDATE, DELETE |

Only the administrator deletes words and phrases, directly in the database; cascades remove the related stars and scores. `db/init` creates `whetstone_app` with its password from `.env` when the database volume is new, which keeps passwords out of migrations. Migrations grant its permissions.

Integration tests must prove that `whetstone_app` cannot write `users` or delete words or phrases.

## Authentication and security

- **Users** are managed by an admin command (`npm run user -- add|passwd|remove`) that runs in a short-lived container and connects as `whetstone_admin`. It prompts for the password, so it never appears in shell history. `passwd` also deletes that user's sessions, and `remove` asks first. Passwords have at least 8 characters. A question left unanswered for two minutes ends the command, so an abandoned container does not keep running.
- **Sessions:** `express-session` with `connect-pg-simple`. The cookie, `whetstone.sid`, is `HttpOnly`, `Secure` and `SameSite=Lax`, with a 30-day rolling expiry. The session id is regenerated at sign-in.
- **Every request** after sign-in checks that the user still exists.
- **CSRF:** reject any non-GET request whose `Origin` header is present and is not one of the app's own addresses (`APP_ORIGINS`), and require a JSON content type on bodies. Browsers always send `Origin` on cross-site writes; clients that are not browsers send none and are not affected.
- **Sign-in throttling:** `express-rate-limit` allows 10 failures per email in 15 minutes. It is keyed on email because behind Docker many clients can appear to share one address.
- **Passwords** are hashed with `@node-rs/argon2`. An unknown email takes as long to refuse as a wrong password.
- **Headers:** `helmet`, with HSTS off. Browsers apply HSTS to every port of a host name, so on `localhost` it would force HTTPS on other local apps.
- **Address settings** come from the environment, so changing how the app is reached needs no code change. `.env` holds `LAN_ADDRESS` (`192.168.1.20`); Compose gives it to Caddy and builds the app's `APP_ORIGINS` from it (`https://192.168.1.20:9443` and `https://localhost:9443`). `COOKIE_SECURE` (true) and `TRUST_PROXY` (1, for Caddy) are set in Compose; local development over `http://localhost` sets them to false and 0.
- **Ownership:** the user id always comes from the session, never from the request.
- **Secrets:** database passwords and the session secret live in `.env`, which is never committed.

Only Caddy's ports are published; the app and Postgres are not reachable from other devices. No port is forwarded on the router, so nothing is reachable from the internet.

## Pronunciation

The browser's speech synthesis reads the word. The app stores and serves no audio. The voice comes from the device or browser, so it differs between them, and some browser voices send the text to the browser maker's service. The Android app uses the phone's text-to-speech engine instead.

## API

JSON under `/api`. All routes except sign-in, sign-out and health need a session. Request schemas and response types are in `packages/shared`. Entries come back with `examples` and `synonyms` as lists.

| Method and path | Purpose |
| --- | --- |
| `POST /auth/login`, `POST /auth/logout` | Sign in and out |
| `GET /me` | Email and overall score |
| `GET /words`, `GET /phrases` | Every entry, with the caller's star and score |
| `POST /words`, `POST /phrases` | Add |
| `PUT /words/:id`, `PUT /phrases/:id` | Edit |
| `PUT /words/:id/star`, `PUT /phrases/:id/star` | `{ starred }` |
| `POST /phrases/:id/confirm-author` | Clear `unverified_author` |
| `GET /practice/next` | `{ clue }`: a drawn word's clues with the answer removed, or null when there are no words |
| `POST /practice/check` | `{ id, answer }` returns `{ correct, answer, wordScore, totalScore }`; `answer` may be empty |
| `GET /health` | Process and database check |

| Status | Meaning |
| --- | --- |
| 400 | Validation failed; body names the fields |
| 401 | Not signed in, or wrong email or password |
| 403 | Write from another site |
| 404 | Entry no longer exists |
| 409 | Duplicate word or phrase; body holds the existing entry's `id` |
| 415 | Body is not JSON |
| 429 | Too many sign-in attempts |

Adding answers 201 with the entry; editing and confirming answer 200 with it; starring and sign-out answer 204.

Changing the author through `PUT` clears `unverified_author`. `POST` accepts the flag.

### Input normalising

Done by the API, using `packages/shared`:

- Synonyms: accept a string or list, split on comma or semicolon; trim, drop blanks and duplicates ignoring capitals, store joined by `; `. May be empty.
- Examples: accept a list or one per line; trim, drop blanks and duplicates, store one per line. Never split on commas or semicolons.
- Longest values, in characters: word 100, phrase 600, author 200, synonyms 2000, definition, interpretation and examples 5000. The limits on words and phrases keep their unique keys small enough for Postgres to index.

## Web app

- On start the app asks `GET /me` who is signed in. A 401 goes to sign-in, remembering the view; any other failure keeps the view and offers Retry.
- A 401 on any later request means the session has expired, and goes to sign-in the same way.
- Whether the desktop menu is collapsed is kept in `localStorage` under `whetstone.menu`, and each view's filters under `whetstone.filters.words` and `whetstone.filters.phrases`.
- The collections and the current Practice turn belong to the signed-in frame, so signing out or an expired session drops them and the next user starts from a fresh load.
- Icons are inline SVG and fonts come from the device, so nothing is fetched from the internet.
- The sign-in screen, each view and the add and edit dialog are loaded only when needed, which keeps the first download within the build's size budget.
- The add and edit forms check with the shared schemas before sending, and show the server's messages the same way. The saved entry comes back in the response and goes straight into the loaded collection.
- The shared schemas switch off Zod's code generation, which the content security policy would block.

## Search and ordering

The client loads the whole collection once someone is signed in, then shuffles, searches and filters in memory. At a few thousand entries or fewer this is a small download and search is instant. Match order and the suggestion list are described in [Design](DESIGN.md#search).

The alternative is server search with `pg_trgm`: it scales to much larger lists but costs a request per keystroke. Revisit if the collection passes about 10,000 entries.

Another user's changes appear on the next load. A 404 from any action reloads the list.

## Practice

### Selection

Weight is `1 / (1 + score)`. One query does the weighted draw:

```sql
SELECT w.id
FROM words w
LEFT JOIN user_entry_stats s ON s.word_id = w.id AND s.user_id = $1
ORDER BY -ln(1.0 - random()) * (1 + COALESCE(s.score, 0))
LIMIT 1;
```

Each draw is independent, so the same word can come up twice in a row. A missed word at score 0 weighs the same as an unseen one.

### Matching

```
matchKey(text) = NFKD → remove combining marks → lower case → keep only letters and digits
```

This ignores case, spaces, accents and punctuation. An answer is correct when both keys are equal. The same function makes `word_key` and `phrase_key`. Text whose key is empty is rejected. Letters that do not decompose, such as `ø`, must be typed as they are.

### Score updates

One transaction, two clamped statements. `$3` is `1` or `-1`.

```sql
INSERT INTO user_entry_stats (user_id, word_id, score, last_practiced)
VALUES ($1, $2, GREATEST($3, 0), now())
ON CONFLICT (user_id, word_id) DO UPDATE
SET score = LEAST(GREATEST(user_entry_stats.score + $3, 0), 100),
    last_practiced = now()
RETURNING score;

INSERT INTO user_scores (user_id, total_score)
VALUES ($1, GREATEST($3, 0))
ON CONFLICT (user_id) DO UPDATE
SET total_score = LEAST(GREATEST(user_scores.total_score::bigint + $3, 0), 2147483647)
RETURNING total_score;
```

The `::bigint` cast matters: without it, adding 1 at the maximum raises an overflow error before `LEAST` runs.

### Masking

The answer is replaced with `_____` in every clue: definition, examples and synonyms in Practice. The Lexicon and Phraseology views use the same function when the word or phrase is hidden.

Masking hides other forms of the word: shared stems (Porter, from `stemmer`), so `abhor` also hides `abhorred`; longer words containing it; and close relatives such as `persuasive` and `persuade`. It also catches different spacing, such as `bonafide` for `bona fide`. It errs towards hiding too much. Irregular forms such as `arise` and `arose`, and some relatives such as `opine` and `opinion`, are not caught.

## Deployment

Home network only, on a Windows PC.

- `docker compose up -d` runs `caddy`, `app` and `db`, all with `restart: unless-stopped`.
- Before the app starts, a `migrate` service applies new migrations with the admin role and exits. The app never holds the admin password.
- The PC must stay awake, and Docker Desktop must start when you sign in to Windows.

### Reaching the app

Devices open the PC's address in a browser, for example `https://192.168.1.20:9443`. On the PC itself, `https://localhost:9443` also works. The app works without an internet connection.

Caddy issues the certificate from its own certificate authority, so no domain is needed:

```
{
    default_sni {$LAN_ADDRESS}
    servers {
        protocols h1 h2
    }
}

{$LAN_ADDRESS}, localhost {
    tls internal
    reverse_proxy app:3000
}
```

`default_sni` is needed because browsers send no server name when connecting to an IP address. HTTP/3 is off because only TCP ports are opened.

| Piece | Setting |
| --- | --- |
| Fixed address | A DHCP reservation on the router; the certificate and `LAN_ADDRESS` depend on it |
| Certificate store | A `caddy_data` volume mounted at `/data`, which must survive restarts and rebuilds |
| Trust | Each device installs Caddy's root certificate once ([README](../README.md#trusting-the-certificate)) |
| Ports | 9443 on the PC, mapped to Caddy's 443, which leaves 80 and 443 free. Plain HTTP is not offered |
| Network type | The PC's Wi-Fi or Ethernet connection is marked Private in Windows |
| Firewall | A rule allows inbound 9443 on private networks. Docker Desktop adds its own rule for public networks; disable it if the PC joins networks you do not trust |

### Backups

A scheduled task runs `pg_dump -Fc` inside the database container and copies the file out with `docker compose cp`. Do not redirect the dump with PowerShell `>`, which corrupts binary output in Windows PowerShell 5.1. Keep a copy off the PC and test a restore before relying on it.

Also back up the `caddy_data` volume once. Losing it means installing a new certificate on every device. It holds the authority's private key, which could be used to impersonate websites to those devices, so store the copy as a secret.

## Testing

| Level | Covers |
| --- | --- |
| Unit (`packages/shared`) | match keys, normalising, masking |
| API integration (real Postgres) | every route, role grants, cascades, score clamping at 0, 100 and the integer maximum, one user cannot change another's data |
| Component | sign-in, session expiry, menu, filters, reveal, search ranking |
| End to end (Playwright, phone and desktop sizes) | sign in, swipe and arrow keys, search, star, practice, add, edit |

GitHub Actions runs `npm test`, the build and a formatting check of the code on every pull request and every push to `main`, with Postgres started from the Compose files.
