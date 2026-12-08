# CLAUDE.md

Whetstone is a web app for browsing and practising a shared collection of words, phrases and quotes.

## Documents

| File | Holds |
| --- | --- |
| `README.md` | Features, stack, setup and commands |
| `docs/Whetstone Overview.md` | Requirements |
| `docs/PLAN.md` | Phases and open items |
| `docs/ARCHITECTURE.md` | Stack, layout, schema, API, security, deployment |
| `docs/DESIGN.md` | Screens, interactions, states |

## Working with the user

- Challenge assumptions at every step, including the user's. Offer alternatives with pros, cons and a recommendation.
- When something changes, update the affected docs in the same change. Do not keep a log of decisions.
- Write in plain, descriptive language. No reference codes or size estimates.

## Rules that must not break

- The app's database account never writes to `users` and never deletes words or phrases.
- The ingestion scripts are a separate deliverable: keep them out of the app's plan, architecture and design.
- The user id comes from the session, never from the request.
- Score changes are single clamped SQL updates: word score 0 to 100, total 0 to 2147483647.
- Answer matching ignores case, spaces, accents and punctuation, with no typo tolerance.
- Examples are never split on commas or semicolons.
- Practice never sends the answer before Check, and masks it in every clue.
- Never run `scripts/preparse.py --force` without asking: it overwrites hand corrections.

## Code conventions

- TypeScript strict mode. Validate request bodies with shared Zod schemas.
- API routes call services; services call queries.
- Angular standalone components and signals.
- Schema changes go in a new migration; never edit an applied one.
- Test permissions, cascades and score limits against a real Postgres.

## Environment

Windows with PowerShell 5.1: no `&&`, and `>` corrupts binary output. `psql` is not installed; use it inside the database container.
