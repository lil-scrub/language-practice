# language-practice

Work sheet with general questions to practice a language with a native speaker.

**Live:** https://language-practice.scottlapaglia.com · **Source:** https://github.com/lil-scrub/language-practice

## Architecture

```
frontend/   React + TypeScript (Vite). Calls the API at /api/*.
backend/    Rust (axum + sqlx). Serves /api/* and, in production, the built frontend.
            migrations/ holds SQL migrations, which run automatically on startup.
compose.yaml            Local Postgres for development.
Dockerfile              Single production image: builds the frontend, then the Rust server.
deploy/                 Production compose stack and droplet-side deploy script.
.github/workflows/      CI: build image → push to GHCR → deploy to the droplet.
mise.toml               Tool versions (Node, Rust) and project tasks.
```

```
Browser ──https──▶ Caddy (droplet, auto-TLS) ──▶ app container :8080 ──▶ Postgres container
                                                   ├─ /api/*  → axum handlers
                                                   └─ /*      → static React build
```

In development, Vite (`:5173`) serves the frontend and proxies `/api` to the Rust server on `:3000`.

## Getting started

Requires [mise](https://mise.jdx.dev) and Docker.

```sh
mise install        # Node + Rust at the pinned versions
mise run install    # npm deps + crates
mise run dev        # Postgres, API on :3000, web on http://localhost:5173
```

## Tasks

| Task | What it does |
| --- | --- |
| `mise run dev` | Start Postgres, the API and the web dev server |
| `mise run check` | clippy, Rust tests, rustfmt and TypeScript checks |
| `mise run db:reset` | Wipe and restart the local database |
| `mise run build` | Build the production Docker image locally |
| `mise run deploy` | Push `main` and watch the deploy workflow |
| `mise run logs` | Tail production logs on the droplet |

## Database

Postgres 17. Add a migration as `backend/migrations/NNNN_description.sql`; it runs on the next server start, locally and in production. Local connection: `postgres://app:app@localhost:5925/app`.

## Vocab practice

Each account's word list is in `vocab_words`. It holds only the hanzi, plus any pinyin or English changed from the dictionary. New accounts begin with the words in `STARTERS` in `backend/src/vocab.rs`. Pinyin and meanings come from [CC-CEDICT](https://cc-cedict.org/) (CC BY-SA 4.0), bundled as `backend/data/cedict.txt.gz`; `mise run dict:update` downloads the latest. Sounds use the browser's own Chinese voice.

Submitting the conversation worksheet finds the words in its notes that aren't in the list yet, and adds the ones you keep.

Progress is in `vocab_progress`, and the rules are in `backend/src/vocab.rs`:

1. Learn: see everything
2. Chinese → English
3. English → hanzi
4. Sound → hanzi

A right answer moves a word up a level and lengthens the gap before its next review (10 minutes, then 1, 3, 7, 14, 30, 60 and 120 days). A wrong answer moves it down a level, halves its strength and brings it back in a minute.

## Deployment

Every push to `main` builds `ghcr.io/lil-scrub/language-practice` and deploys it to the DigitalOcean droplet, where it lives in `~/apps/language-practice`. Caddy routes `language-practice.scottlapaglia.com` to the app and handles HTTPS. The production database password is generated on first deploy and stored in `~/apps/language-practice/.env` on the droplet.

Repository secrets used by CI: `DROPLET_HOST`, `DROPLET_USER`, `DROPLET_SSH_KEY`, plus the sign-in secrets below.

## Sign-in

In production the whole site requires Google sign-in (`backend/src/auth.rs`), limited to the addresses in `ALLOWED_EMAILS`. If any setting is missing, the site stays locked. Local development skips sign-in through `AUTH_DISABLED` in `mise.toml`.

Create an OAuth client of type "Web application" in the [Google Cloud console](https://console.cloud.google.com/auth/clients) with the redirect URI `https://language-practice.scottlapaglia.com/api/auth/callback`, then set these repository secrets and re-run the deploy workflow:

- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
- `ALLOWED_EMAILS`: comma-separated Google account addresses

Stroke-order data comes from `hanzi-writer-data` (Arphic Public License).
