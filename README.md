# Whetstone

Whetstone is a mobile-friendly web app for sharpening a personal collection of words, phrases and quotes. You browse it, star favourites and drill the words until they stick. Several users share one collection, and each keeps their own stars and scores.

Further reading: [Plan](docs/PLAN.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md)

## Features

- **Lexicon:** one word at a time with its definition, examples and synonyms.
- **Phraseology:** phrases and quotes with author and interpretation; unconfirmed authors are marked.
- **Navigate:** swipe on a phone; arrow keys or click on a desktop, with `/` to search.
- **Search:** suggestions appear as you type, with matching letters highlighted.
- **Filters:** show starred entries only, or hide the word or its meaning and reveal it when ready. Each view remembers them.
- **Practice:** type the hidden word. Lower-scored words come up more often.
- **Scores:** a score for each word and an overall score for each user.
- **Manage:** add and edit words and phrases. Only the administrator deletes them.
- **Appearance:** light or dark, following the device.

## Stack

| Layer | Technology |
| --- | --- |
| Front end | Angular, Angular Material |
| API | Express on Node 26, TypeScript |
| Database | PostgreSQL |
| Hosting | Docker Compose on a home PC, with Caddy for HTTPS on the home Wi-Fi |

## Setup

Running the app needs Docker Desktop. Developing it also needs Node 26.

### 1. Settings

```powershell
Copy-Item .env.example .env
```

Fill in `.env`:

| Setting | Value |
| --- | --- |
| `LAN_ADDRESS` | This PC's address on the home Wi-Fi, shown by `ipconfig` as IPv4 Address |
| `ADMIN_DB_PASSWORD`, `APP_DB_PASSWORD`, `SESSION_SECRET` | A different long random value for each |

This prints a random value you can use:

```powershell
[guid]::NewGuid().ToString('N')
```

The database passwords take effect when the database is first created. Changing them in `.env` later does not change them in the database.

### 2. Start

```powershell
docker compose up -d --build
```

This also creates or updates the database tables. Run the same command again after changing the code. `docker compose down` stops the app; adding `-v` also **deletes the database and the certificate**.

### 3. Add users

The app has no sign-up screen. With the app running, add each user from this PC; you are asked for a password of at least 8 characters. The command stops if a question goes unanswered for two minutes.

```powershell
npm run user -- add name@example.com
```

`passwd` instead of `add` changes a password and signs that user out everywhere. `remove` deletes the user with their stars and scores. Without Node, replace `npm run user --` with `docker compose run --rm --no-deps migrate node apps/api/dist/cli/user.js`.

### 4. Let other devices in

- Reserve `LAN_ADDRESS` for this PC in the router's DHCP settings, so it does not change.
- In Windows network settings, set the Wi-Fi or Ethernet connection to Private.
- In PowerShell opened as administrator, allow the app through the firewall:

```powershell
New-NetFirewallRule -DisplayName "Whetstone" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 9443 -Profile Private
```

Then install the certificate on each device (below) and open `https://` followed by `LAN_ADDRESS` and `:9443`, for example `https://192.168.1.20:9443`. On this PC, <https://localhost:9443> works too. Sign in as one of the users you added.

If an Android phone cannot connect while this PC can, allow the browser the Nearby devices permission: Settings, Apps, the browser, Permissions. Android 17 blocks the local network without it.

### Trusting the certificate

Each device does this once. With the app running, copy Caddy's root certificate out of its container:

```powershell
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt .
```

Send `root.crt` to the device, then:

| Device | Steps |
| --- | --- |
| iPhone, iPad | Open the file and install the profile in Settings. Then turn on full trust under General, About, Certificate Trust Settings |
| Android | In Settings, search for "CA certificate" and install the file |
| Windows | Open the file, choose Install Certificate and place it in Trusted Root Certification Authorities |

Menu names vary between versions. Firefox may need the certificate imported in its own settings.

## Development

The API and web app run outside Docker and reload as you edit. The database stays in Docker, reachable from this PC only.

```powershell
npm install
```

```powershell
docker compose -f compose.yaml -f compose.dev.yaml up -d db
```

Create or update the tables, and again after adding a migration:

```powershell
npm run dev:migrate
```

Run each of these in its own terminal, then open <http://localhost:4200>:

```powershell
npm run dev:api
```

```powershell
npm run dev:web
```

Restart both after changing `packages/shared`. The tests need the database started as above; they use their own `whetstone_test` database and leave your data alone.

```powershell
npm test
```

GitHub runs the tests, the build and a formatting check on every pull request and every push to `main`.

## Optional setup: starting data

A separate deliverable that loads a spreadsheet of existing words and phrases into the app. It is not needed to run the app and needs Python 3.11 or newer.

### Pre-parse

`scripts/preparse.py` reads `inputs/sample.ods`, cleans it, fills blank values and writes review files to `outputs/review/`.

```powershell
python scripts/preparse.py
```

| Option | Effect |
| --- | --- |
| `--offline` | Skip online lookups; use the cache and drafted values |
| `--force` | Overwrite existing review files, **discarding your corrections** |

Online lookups use the Free Dictionary API and Datamuse. From 1 January 2027, Datamuse needs a key in the `DATAMUSE_API_KEY` environment variable.

### Review

Check and correct the files in `outputs/review/`. Only reviewed rows should be loaded.

### Ingestion

`scripts/ingest.py` adds the reviewed rows through the app's API. With the app running and a user added, preview a file first. You are asked for that user's email and password.

```powershell
python scripts/ingest.py words outputs/review/words.csv
```

The preview changes nothing. It shows how many rows would be inserted or skipped and which would fail. To insert them, add `--write`:

```powershell
python scripts/ingest.py words outputs/review/words.csv --write
```

Do the same with `phrases` and `outputs/review/phrases.csv`, then `quotes` and `outputs/review/quotes.csv`.

| Option | Effect |
| --- | --- |
| `--write` | Insert the rows |
| `--url` | Address of the app; `https://localhost:9443` if not given |
| `--email` | Sign in with this email without being asked for it |
| `--ca` | The certificate file, if this PC does not [trust it](#trusting-the-certificate) |

Entries already in the app are skipped and never changed, so correcting a CSV file does not update them. Edit those in the app.

The script's tests do not touch the app or your data:

```powershell
python -m unittest discover -s scripts
```
