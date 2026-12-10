<p align="center">
  <img src="docs/banner.webp" alt="Whetstone: words, phrases and quotes, kept sharp by practice" width="100%">
</p>

<p align="center">
  <a href="https://github.com/0x2DF/Whetstone/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/0x2DF/Whetstone/ci.yml?branch=main&style=for-the-badge&label=CI"></a>
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="Angular 22" src="https://img.shields.io/badge/Angular-22-dd0031?style=for-the-badge&logo=angular&logoColor=white">
  <img alt="Node 26" src="https://img.shields.io/badge/Node-26-5fa04e?style=for-the-badge&logo=node.js&logoColor=white">
  <img alt="PostgreSQL 18" src="https://img.shields.io/badge/Postgres-18-336791?style=for-the-badge&logo=postgresql&logoColor=white">
</p>

<p align="center">
  <b>A mobile-friendly web app for sharpening a collection of words, phrases and quotes.</b><br>
  Browse it, star favourites and drill the words until they stick.<br>
  Several users share one collection, and each keeps their own stars and scores.
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#setup">Setup</a> ·
  <a href="#development">Development</a> ·
  <a href="#android-app-sdk-build">Android app</a> ·
  <a href="#under-the-hood">Under the hood</a>
</p>

<p align="center">
  <img src="docs/screens/lexicon-desktop.png" alt="Lexicon on a desktop: the menu with the overall score beside one word, its definition, examples and synonyms" width="100%">
</p>

## On a phone

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/screens/lexicon-phone.png" alt="A word with its score, definition, examples and synonyms"><br><sub><b>Lexicon.</b> One word at a time. Swipe for the next.</sub></td>
    <td width="25%" valign="top"><img src="docs/screens/practice-clue.png" alt="Practice clue with the answer blanked out of the example"><br><sub><b>Practice.</b> The word is masked in every clue.</sub></td>
    <td width="25%" valign="top"><img src="docs/screens/practice-result.png" alt="A correct answer with the new word score and total"><br><sub><b>Result.</b> Right adds a point, wrong takes one.</sub></td>
    <td width="25%" valign="top"><img src="docs/screens/phraseology-phone.png" alt="A quote in dark mode, marked as having an unverified author"><br><sub><b>Phraseology.</b> Unconfirmed authors are marked. Shown in dark mode.</sub></td>
  </tr>
</table>

## Features

| Feature | What it does |
| --- | --- |
| **Lexicon** | One word at a time with its definition, examples and synonyms, and a button that reads the word aloud |
| **Phraseology** | Phrases and quotes with author and interpretation; unconfirmed authors are marked |
| **Navigate** | Swipe on a phone; arrow keys or click on a desktop, with `/` to search |
| **Search** | Suggestions appear as you type, with matching letters highlighted |
| **Filters** | Show starred entries only, or hide the word or its meaning and reveal it when ready. Each view remembers them |
| **Practice** | Type the hidden word. Lower-scored words come up more often |
| **Scores** | A score for each word and an overall score for each user |
| **Manage** | Add and edit words and phrases. Only the administrator deletes them |
| **Appearance** | Light or dark, following the device |
| **Android app** | An offline copy that runs entirely on the phone |

<p align="center">
  <img src="docs/screens/search-dark.png" alt="Search suggestions in dark mode, with the typed letters highlighted in a word and in a definition" width="80%">
</p>

## How practice works

1. **Draw.** A word is picked at random, weighted towards low scores: a word with score _s_ has weight 1 / (1 + _s_).
2. **Clue.** You see its definition, examples and synonyms, with the word itself blanked out.
3. **Answer.** Type the word. Case, spaces, accents and punctuation are ignored; spelling is not.
4. **Score.** A right answer adds one point to the word and to your total, a wrong one takes one away. A word's score stays between 0 and 100.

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

## Android app (SDK build)

An APK that runs Whetstone on the phone with no server, network or sign-in, holding a copy of the words, phrases and one user's stars and scores. [How it works](whetstone-apk/README.md).

### Needs

- `npm install`, run in the repository root.
- Microsoft OpenJDK 21: `winget install Microsoft.OpenJDK.21`
- The Android SDK with platform 37 and build tools, in `%USERPROFILE%\Android\Sdk`. Android Studio installs these, or the command-line tools with `sdkmanager`.
- The app running in Docker, to export the data.

The build also has to find both. The JDK installer sets `JAVA_HOME`; check it in a new PowerShell window:

```powershell
$env:JAVA_HOME
```

Tell the build where the Android SDK is, once, from the repository root. Without this it stops with `SDK location not found`:

```powershell
Set-Content whetstone-apk\android\local.properties "sdk.dir=$($env:USERPROFILE -replace '\\','/')/Android/Sdk" -Encoding ascii
```

### Build

```powershell
cd whetstone-apk
```

```powershell
npm install
```

Copy the data. With one user it is chosen for you; otherwise add `-- -Email name@example.com`:

```powershell
npm run export-data
```

Build the app and the APK:

```powershell
npm run build:apk
```

The APK is `whetstone-apk\android\app\build\outputs\apk\debug\app-debug.apk`. Rebuild it after changing the web app.

### Run

To try the build in a browser on this PC, then open <http://localhost:4300>:

```powershell
node scripts/serve.mjs
```

To install on a phone, copy the APK to it and open it. Android asks once to allow installs from the app that opened it, such as Files. With USB debugging on, this installs it from the PC instead:

```powershell
& "$env:USERPROFILE\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
```

Installing a newer APK over the old one keeps the phone's data. To start again from a fresh copy of the database, export it, rebuild, then clear the app's storage in Android's settings for Whetstone before opening it.

The pronunciation button uses the phone's text-to-speech engine. If it cannot play, check that an English voice is installed under Android's text-to-speech settings.

The APK is signed with a debug key made on this PC. It installs on your own devices, but is not suitable for the Play Store, and an APK built on another PC cannot update it without uninstalling first.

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

## Under the hood

```mermaid
flowchart LR
    Browser["Phone or desktop browser"] -->|"HTTPS on the home Wi-Fi"| Caddy
    subgraph Docker["Docker Compose on a home PC"]
      Caddy --> App["Express: API and built Angular app"]
      App --> DB[(PostgreSQL)]
    end
```

| Layer | Technology |
| --- | --- |
| Front end | Angular, Angular Material |
| API | Express on Node 26, TypeScript |
| Database | PostgreSQL |
| Android app | The web app packaged with Capacitor |
| Hosting | Docker Compose on a home PC, with Caddy for HTTPS on the home Wi-Fi |

| Path | What lives there |
| --- | --- |
| [`apps/web`](apps/web) | The Angular app |
| [`apps/api`](apps/api) | The Express API |
| [`packages/shared`](packages/shared) | Validation schemas, types, answer matching and masking, used by both |
| [`db`](db) | Database setup and migrations |
| [`whetstone-apk`](whetstone-apk) | The offline Android app |

- **The answer stays on the server.** Practice does not send the word until you have answered.
- **The database enforces permissions.** The app's account cannot change users or delete words and phrases.
- **One origin.** The same server sends the app and answers the API, so there is no CORS setup.

Further reading: [Requirements](docs/Whetstone%20Overview.md) · [Plan](docs/PLAN.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md)

## Credits

The banner and sign-in screen show Raphael's _The School of Athens_. The screenshots use made-up sample entries.
