# Kasuwa: notes for Claude Code

Kasuwa is a voice-first credit book for market traders: a React 19 + Vite + TypeScript PWA, offline first (IndexedDB via Dexie), with an AWS Amplify Gen 3 backend (managed Postgres, email/password sign-in, Data API, row level security). It is an entry for the AWS Builder Center hackathon **Amplify Your Ideas** (deadline 15 January 2027, 11:59 PM PST). `docs/SUBMISSION_CHECKLIST.md` lists what the entry still needs.

## Ground rules

- Ask the user before every step that publishes, deploys, spends money or reaches outside this machine: `git push`, creating a remote repository, `aws amplifygen3 deploy`, connecting git to Amplify, and above all `aws amplifygen3 deploy -e production`. Say what each one does first.
- Never commit `.secrets/`, `amplify.local.json`, `.amplify/` or `.env` files. They are in `.gitignore`; keep them there.
- Never edit a migration in `migrations/` that has been applied. Schema changes are new files (`aws amplifygen3 local migration create --description <what>`), and each new table gets its grants, `enable row level security` and policies in the same file.
- Keep `amplify.jsonc` free of trailing commas: Amplify refuses the file with one. Prettier is told to skip it.
- Run `npm run lint`, `npm test` and `npm run build` before saying a change works.

## Set up

Needs Node.js 22.12 or later.

```bash
npm ci
npm run dev          # app only; the book stays in the browser, backup is off
npm test             # vitest: parser, ledger, sync, migration + RLS (PGlite), app journeys
npm run lint
npm run format       # prettier
npm run build        # tsc + vite build into dist/
npm run icons        # re-render icons after editing src/assets/kasuwa-mark.svg
```

## The Amplify agent skill

The hackathon asks for proof that the Amplify skill from the Agent Toolkit for AWS was installed and used. Install it in Claude Code, once:

```
/plugin install aws-core@claude-plugins-official
/reload-plugins
```

Then use the **aws-amplify** skill for every Amplify step below. It covers `aws amplifygen3` commands, `amplify.jsonc`, migrations, auth and deploys. Keep a record for the submission: a screenshot of `/plugin` showing `aws-core` installed, and the Claude Code transcript where the skill runs the deploy. `docs/AMPLIFY_SKILL.md` says how the skill shaped this project.

## Run with the backend locally

Needs the latest AWS CLI v2 and Docker (or Finch) running. `amplify.jsonc` already exists, so do **not** run `local init` (it rewrites the file).

```bash
aws amplifygen3 local run
```

This starts Postgres, auth and the Data API, applies `migrations/`, and starts the Vite dev server with `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`. Start the app only this way when you need the backend: the local backend trusts only the dev server it starts. Run it in the background and wait for the dev server's ready line. Local emails go to the Mailpit inbox it prints.

## Push to Codeberg

The code lives at https://codeberg.org/nwabu001/kasuwa (remote `origin`). Do not use GitHub: the owner's GitHub accounts are suspended. The repo-local git identity is `nwabu001` / `nwabu001@noreply.codeberg.org`. The repository is **public** (made public on the user's request, 2026-12-12) so the judges can reach it. Never commit anything private to it.

```bash
git status                     # check that nothing secret is staged
git push origin main
```

## Deploy to AWS Amplify

Only after the user says yes. The app runs on the free Basic plan.

```bash
aws login                                  # if not signed in
aws amplifygen3 app list                   # checks the credentials
aws amplifygen3 app get --app kasuwa       # before the first deploy: is the name already taken in this account?
aws amplifygen3 deploy                     # preview environment; prints the URL
```

- The first deploy creates the backend and can sit in `Queued` while the database is created. Check with `aws amplifygen3 app get --app kasuwa --output json` (`Backend.Status`).
- The deploy applies `migrations/`, then runs a security lint. Read any `Warning:` lines and tell the user.
- Take the app's URL from the CLI output, never from a template.
- Test the preview on a phone: create an account, add a sale, go offline, add another, reconnect, check both sync.
- Production only on the user's own yes: `aws amplifygen3 deploy -e production`.
- Optional, after the first CLI deploy: deploy on every push with `aws amplifygen3 app edit --git . --git-branch main` (Amplify Hosting cannot connect to Codeberg, so this needs a GitHub, GitLab or Bitbucket mirror; otherwise deploy each update with the CLI).

## Code map

- `src/lib/parser.ts`: English/Pidgin sentence to `{kind, customerName, amountMinor, items, dueDate}`. Add a test in `tests/parser.test.ts` for every new phrase.
- `src/lib/ledger.ts`: balances, FIFO matching of payments to credits, overdue, aging, dashboard.
- `src/lib/trust.ts`: trust level and suggested credit limit.
- `src/db/repo.ts`: every write to IndexedDB. Each write stamps `updatedAt` and sets `dirty: 1` for sync.
- `src/sync/sync.ts`: push dirty rows, pull by `server_updated_at` cursor, newest edit wins. `src/sync/remote.ts` talks to the Data API.
- `src/state/AppContext.tsx`: live data, auth session, background sync, toasts.
- `migrations/`: tables `profiles`, `customers`, `entries`, view `customer_balances`, all owner-only by RLS. `tests/migration.test.ts` proves it.
- Money is always an integer of minor units (kobo). Dates for due days are `yyyy-mm-dd` strings in local time.

## Before submitting

Go through `docs/SUBMISSION_CHECKLIST.md` with the user. The demo video script is `docs/VIDEO_SCRIPT.md` and the article draft is `docs/ARTICLE.md`; both are the user's to record, edit and publish.
