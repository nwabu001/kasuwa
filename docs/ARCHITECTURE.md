# Kasuwa architecture

## Goals

1. Recording a sale must take one breath: say it, check it, save it.
2. Nothing may depend on a network connection to save.
3. A trader's book is private to them, enforced by the database, not only by the app.
4. Running costs stay at zero for a small trader: no per-sale AI or SMS charges.

## Pieces

### On the phone

| Layer | Files | Notes |
|---|---|---|
| Speech | `src/lib/speech.ts` | Web Speech API (`en-NG`). Where it is missing the app falls back to typing; the same parser handles both. |
| Parser | `src/lib/parser.ts`, `numbers.ts`, `dates.ts` | Rule-based, runs locally. Reads money as `45k`, `45,000`, `₦45000`, `forty-five thousand`, `1.5m`, and "2 bags at 5k each". Tells credit from payment with weighted English and Pidgin signals ("carry for credit", "go pay", "don pay", "bring 5k come", "bashi"). Finds the customer with honorifics (Mama, Alhaji, Iya, Oga, Chief…) and fuzzy-matches names already in the book. Reads due dates such as "Friday", "next week", "month end", "in 3 days", "by the 25th". Returns a confidence and the list of missing fields, so the screen asks for what it did not hear. |
| Book | `src/db/db.ts`, `src/db/repo.ts` | Dexie over IndexedDB. Tables `customers`, `entries`, `meta`. Every write stamps a strictly increasing `updatedAt` and sets `dirty`. Deletes are soft (`deletedAt`). |
| Ledger | `src/lib/ledger.ts` | Payments clear the oldest credit first (FIFO). Credit with no agreed date is due after 14 days. Produces open and settled credits, days late, aging buckets and the dashboard. |
| Trust | `src/lib/trust.ts` | Share of credits paid within 3 days of the due date, minus a penalty for money late now, plus a bonus for three on-time payments in a row. Levels: new, reliable (75+), fair (50+), watch. Suggested limit is the biggest credit repaid on time, times 1.25, 1 or 0.5. |
| Reminders | `src/lib/reminders.ts`, `statement.ts` | Gentle or firm text in English or Pidgin, with the shop name and pay note. Opened with `wa.me` or `sms:` links, so the trader sends it from their own phone. |
| App shell | `src/state/AppContext.tsx`, `src/App.tsx` | Live queries, session, sync scheduling, toasts. A service worker (vite-plugin-pwa, Workbox) caches the app for offline use and offers updates. |

### On AWS (Amplify Gen 3)

| Piece | Where | Notes |
|---|---|---|
| Hosting | `amplify.jsonc` `deploy` | `npm ci`, `npm run build`, publish `dist/`, SPA fallback to `/index.html`. |
| Auth | `amplify.jsonc` `backend.auth` | Email and password, minimum 8 characters. |
| Database | `migrations/20261211133000_create_kasuwa_ledger.sql` | `profiles`, `customers`, `entries`, view `customer_balances`. |
| Data API | Amplify's PostgREST-compatible API | Used by `src/sync/remote.ts` through `@aws-amplifygen3/backend-client-js`. |

## Security model

- Each table has `owner_id text default auth.uid()` and row level security with select, insert, update and delete policies limited to `(select auth.uid())`.
- An entry's insert and update policies also check that its `customer_id` belongs to the same owner, so nobody can attach entries to another trader's customer.
- A trigger in its own `private` schema (`set search_path = ''`) keeps `owner_id` and `created_at` fixed, refuses an update older than the stored row (newest edit wins), and stamps `server_updated_at` from the database clock.
- The view uses `security_invoker = true`, so RLS applies through it.
- The anonymous role has no grants. The browser holds only the publishable key.
- `tests/migration.test.ts` applies the real migration to PGlite with a stand-in `auth` schema and checks all of the above.
- The production build sets a Content Security Policy whose `connect-src` is the app's own backend only.

## Sync protocol

`syncOnce(db, remote)` in `src/sync/sync.ts`:

1. Push the profile if it changed; pull it if the server's is newer.
2. Push dirty customers, then dirty entries (so foreign keys hold), 200 at a time, with upsert on `id`. A row's `dirty` flag is cleared only if it was not edited again while the push was in flight.
3. Pull customers and entries whose `server_updated_at` is after the saved cursor minus 2 minutes (to cover clock and transaction overlap), ordered by `server_updated_at, id`, 1000 at a time.
4. Merge: a pulled row replaces the phone's copy when the phone has no unsent change to that row, or when the server's edit is newer.
5. Save the cursors and `lastSyncedAt`.

The app runs a sync 2.5 seconds after a change, once a minute, when the app returns to the foreground and when the network comes back. A failed sync leaves every dirty flag in place, so nothing is lost. `tests/sync.test.ts` covers two phones, conflicts, deletes and a network failure halfway.

### Accounts on a phone

- First sign-in on a phone: the book already there is marked dirty and uploaded to the new account.
- Signing in to a different account on a phone that holds someone else's book asks before replacing it.
- Signing out removes the book from the phone; it stays in the account.

## Why no AI service in version 1

An LLM would understand more unusual sentences, but it would need a server, cost money per sale, fail offline, and send every sale off the phone. The rule-based parser handles the common patterns traders use, is tested, and is free. Amazon Bedrock is on the roadmap as an optional fallback for sentences the local parser scores low, behind the trader's account.
