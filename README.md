<p align="center">
  <img src="docs/brand/kasuwa-lockup.png" alt="Kasuwa: Say the sale. Kasuwa keeps the book." width="560" />
</p>

<p align="center">
  <b>A voice-first credit book for market traders.</b><br />
  Say a credit sale in English or Nigerian Pidgin. Kasuwa writes it down, tracks who owes what and who is late,<br />
  and helps you send a polite WhatsApp reminder. It works with no data and backs up when you reconnect.
</p>

<p align="center">
  Built with AWS Amplify Gen 3 for the <b>Amplify Your Ideas</b> hackathon.
</p>

<p align="center">
  <b>Live app:</b> not deployed yet (the Amplify URL goes here after <code>aws amplifygen3 deploy</code>) ·
  <b>Code:</b> <a href="https://codeberg.org/nwabu001/kasuwa">codeberg.org/nwabu001/kasuwa</a>
</p>

---

## The problem

Across West Africa, most retail trade happens in open markets and small shops, and much of it runs on credit. A trader gives a regular customer three bags of rice today and expects payment on Friday. Those debts live in a paper notebook, a phone's notes app, or the trader's memory.

That system breaks in predictable ways:

- **Debts are forgotten or disputed.** A page gets wet, a note is unclear, and money that was owed simply disappears.
- **Chasing money is awkward.** Asking a long-time customer to pay feels rude, so traders put it off until the debt is old and hard to collect.
- **Credit decisions are guesses.** Traders decide many times a day who to trust, without any view of how each customer has paid before.
- **Typing is slow at a busy stall.** Ledger apps built for accountants expect forms. A trader with goods in both hands needs to *say* what happened.
- **Data is expensive and patchy.** An app that needs a connection to save a sale is useless in a market hall.

## What Kasuwa does

| | |
|---|---|
| 🎙 **Say the sale** | Tap the microphone and say *"Mama Ngozi carry 3 bags rice for credit, 45k, she go pay Friday"*. Kasuwa understands English and Pidgin, picks out the customer, the amount (`45k`, `45,000`, `forty-five thousand`), the goods, and the due date, and shows you what it understood before saving. Typing works the same way. |
| 📒 **A real ledger** | Credit sales and repayments per customer, running balances, and a full history you can edit or undo. Repayments clear the oldest debt first, the way traders think about it. |
| ⏰ **Know who is late** | A dashboard of money owed, money overdue, what is due in the next three days, how late the money is (aging), and what came in this week. |
| 🤝 **Trust score** | From the trader's own records only: *Pays on time*, *Sometimes late*, or *Watch closely*, with the reasons and a suggested credit limit. Kasuwa warns you before you give more credit to someone over their limit. |
| 💬 **Polite reminders** | A gentle or firm message in English or Pidgin, with your shop name and how to pay you, opened in your own WhatsApp or SMS. Kasuwa never messages anyone itself. |
| 📶 **Works offline** | Everything is saved on the phone first (IndexedDB). It installs like an app (PWA) and opens without data. |
| ☁️ **Backup and sync** | A free account backs the book up to AWS and keeps two phones in step. Each change syncs safely: newest edit wins, deletes travel too, and nothing is lost when the network drops halfway. |
| 📤 **Your data is yours** | Share a statement with a customer, download a spreadsheet (CSV), or save and restore a full backup file. |
| 🌍 **Made for the region** | Naira by default, plus cedi, shilling, CFA franc, rand and more. Nigerian phone numbers are understood as written (`0803…`). |

## Screenshots

Screenshots are not included yet. Run `npm run dev`, tap **Try it with sample customers**, and capture the Home, Add, Customer and Remind screens on a phone-sized window. Save them as `docs/screenshots/home.png`, `add.png`, `customer.png` and `remind.png`, then add them here:

```markdown
<img src="docs/screenshots/home.png" width="240" /> <img src="docs/screenshots/add.png" width="240" />
<img src="docs/screenshots/customer.png" width="240" /> <img src="docs/screenshots/remind.png" width="240" />
```

## How it is built

```
 Phone (PWA)                                         AWS Amplify Gen 3
 ┌─────────────────────────────────────┐            ┌───────────────────────────────┐
 │ React 19 + Vite + TypeScript         │            │ Hosting (static site + CDN)   │
 │                                      │            │                               │
 │ Speech (Web Speech API)              │   HTTPS    │ Auth (email + password)       │
 │   ↓                                  │ ─────────▶ │                               │
 │ Parser: English/Pidgin → entry       │            │ Data API (PostgREST)          │
 │   ↓                                  │            │   ↓                           │
 │ IndexedDB (Dexie): the book          │  ◀──────── │ Postgres                      │
 │   ↓                                  │   sync     │   customers, entries,         │
 │ Ledger maths, trust, reminders       │            │   profiles, customer_balances │
 │                                      │            │   row level security on all   │
 │ Service worker: works offline        │            │                               │
 └─────────────────────────────────────┘            └───────────────────────────────┘
```

- **Offline first.** The phone's IndexedDB is the working copy. Every change gets a client UUID, an edit time and a "dirty" flag. The sync engine (`src/sync/sync.ts`) pushes dirty rows, then pulls rows changed on the server since the last sync. The newest edit wins, on the phone and on the server (a database trigger refuses older updates). Deletes are soft, so they sync too.
- **Security in the database.** Every table has row level security: a trader can read and write only their own rows, and an entry can only point at one of their own customers. The browser holds only the publishable key. Tests run the real migration in an in-process Postgres (PGlite) and prove that a second user sees nothing and cannot write into someone else's book.
- **The parser runs on the phone.** No AI service is called, so it works offline, costs nothing per sale, and keeps sales private. See `src/lib/parser.ts` and its 27 tests.
- **Small first load.** The backend client loads only when someone signs in or syncs.
- **Strict Content Security Policy.** The production build allows network calls only to the app's own Amplify backend.

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Project layout

```
amplify.jsonc              Amplify Gen 3 app: build, SPA fallback, auth settings
migrations/                Postgres schema, grants and row level security (SQL)
src/
  lib/parser.ts            English/Pidgin sentence → credit sale or payment
  lib/ledger.ts            balances, FIFO matching, overdue, aging, dashboard
  lib/trust.ts             payment behaviour → trust level and credit limit
  lib/reminders.ts         reminder text, WhatsApp/SMS links
  db/                      IndexedDB schema and every write to the book
  sync/                    sync engine and the Amplify Data API adapter
  state/AppContext.tsx     app state, auth, background sync
  pages/, components/      the screens
  i18n/strings.ts          English and Pidgin interface text
tests/                     parser, ledger, sync, database security, app journeys
scripts/build-icons.mjs    renders the logo into every icon size
docs/                      architecture, article, video script, submission checklist
```

## Run it

You need **Node.js 22.12 or later**.

```bash
npm ci
npm run dev        # the app, with the book on this device only
npm test           # 59 tests: parser, ledger, sync, database security, app journeys
npm run lint
npm run build      # production build in dist/
```

`npm run dev` on its own runs the full app without a backend: sign-in and backup are switched off and say so.

### With the Amplify backend on your computer

This needs the **AWS CLI v2 (latest)** and **Docker** (or Finch) running.

```bash
aws amplifygen3 local run
```

`local run` starts the local Postgres, auth and Data API, applies the files in `migrations/`, and starts the Vite dev server with `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` set. Start the app this way, not with `npm run dev` alongside, because the local backend trusts only the dev server it starts. Emails (such as password resets) go to the local Mailpit inbox it prints.

## Deploy to AWS Amplify

Kasuwa runs on the free **Amplify Basic plan**. Amplify Gen 3 is part of the AWS CLI (`aws amplifygen3`).

1. Install the latest **AWS CLI v2** and sign in with `aws login`.
2. Check the credentials: `aws amplifygen3 app list`.
3. Deploy to the preview environment:

   ```bash
   aws amplifygen3 deploy
   ```

   Amplify reads `amplify.jsonc`, creates the Postgres backend on the first deploy, applies `migrations/`, runs `npm ci` and `npm run build`, and prints the app's URL. The very first deploy can wait in `Queued` while the database is created; `aws amplifygen3 app get --app kasuwa` shows its status. After migrations, the deploy runs a security lint and prints any finding as a `Warning:` line.
4. Open the URL on a phone, create an account, and record a sale. Turn on airplane mode, record another, then turn it off and watch it back up.
5. When the preview works, deploy production: `aws amplifygen3 deploy -e production`.
6. Deploy updates the same way, with `aws amplifygen3 deploy` from your machine. The code is hosted on Codeberg, which Amplify Hosting cannot connect to, so deploys go through the CLI rather than on every git push. (If you host a mirror on GitHub, GitLab or Bitbucket, `aws amplifygen3 app edit --git . --git-branch main` can deploy on every push; do the first deploy with the CLI, because a git push alone does not create the backend.)

The publishable key in the browser only grants the anonymous role, and row level security protects every row. Nothing that bypasses it is ever shipped to the browser.

### Building with the Amplify agent skill

Kasuwa was built following the **aws-amplify** skill from the [Agent Toolkit for AWS](https://github.com/aws/agent-toolkit-for-aws): Gen 3 project layout, migrations that grant, enable RLS and add policies in the same file, `security_invoker` views, `amplify.jsonc` for a Vite single-page app, and the client set-up. In Claude Code, install it with:

```
/plugin install aws-core@claude-plugins-official
/reload-plugins
```

See [docs/AMPLIFY_SKILL.md](docs/AMPLIFY_SKILL.md) for what the skill decided in this project.

## Accessibility and quality

- Mobile first, large touch targets (48px), works one-handed with the bottom bar.
- Every control has a label; dialogs trap focus and close with Escape; status changes are announced.
- Respects dark mode and reduced motion.
- Formula injection is blocked in CSV exports; inputs are length-limited on the phone and in the database.

## Roadmap

- Amazon Bedrock for harder sentences (mixed Yoruba, Hausa and Igbo words), behind the user's account so cost stays controlled.
- Reminders that go out on a schedule the trader approves.
- Supplier credit: what the trader owes their wholesaler.
- Shared books for a stall with more than one seller.

## License

[MIT](LICENSE)
