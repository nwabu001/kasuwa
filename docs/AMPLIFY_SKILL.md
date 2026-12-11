# How the Amplify agent skill shaped Kasuwa

The hackathon asks every entry to show that the **Amplify skill** from the [Agent Toolkit for AWS](https://github.com/aws/agent-toolkit-for-aws) was installed and used to build the app. This page records what the skill (`aws-amplify`, in the `aws-core` plugin) decided in this project, so the judges can match it against the code.

## Install

In Claude Code:

```
/plugin install aws-core@claude-plugins-official
/reload-plugins
```

With the AWS CLI 2.35 or later you can also run `aws configure agent-toolkit`, or add just this skill with `aws agent-toolkit add-skill --skill-name aws-amplify`.

## What the skill decided

| Decision | Skill guidance | Where in Kasuwa |
|---|---|---|
| Use Amplify **Gen 3**, not Gen 2 | "Nothing, or no project: Gen 3 with its database and sign-in." | `amplify.jsonc` at the root, `aws amplifygen3` commands everywhere |
| Vite SPA hosting | `deploy` block with install, build and output folder; `spa_fallback` for client-side routes | `amplify.jsonc` |
| Sign-in | `backend.auth` with `emailAndPassword` enabled | `amplify.jsonc`, `src/pages/Account.tsx` |
| Schema as migrations | "Schema changes are new files in `migrations/`… never edit an applied one", named with a 14-digit UTC timestamp | `migrations/20261211133000_create_kasuwa_ledger.sql` |
| Security in the same migration | "A table's migration also grants it, enables RLS and adds its policies (`(select auth.uid())`)" | every table in the migration |
| Owner column | `owner_id text default auth.uid()` referencing `auth."user"(id)` | `profiles`, `customers`, `entries` |
| Tables only in `public` | "`amplify` and `auth` are the platform's" | the migration |
| Safe helper code | trigger function in its own schema with `set search_path = ''` | `private.kasuwa_touch_row()` |
| Views respect RLS | `security_invoker = true` | `public.customer_balances` |
| Browser configuration | inline `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` at build; nothing that bypasses RLS in the browser | `vite.config.ts` `define`, `src/lib/env.ts` |
| Client | `createClient(url, publishableKey)` from `@aws-amplifygen3/backend-client-js`; `auth.signUp.email`, `auth.signIn.email`, `auth.getSession`, PostgREST-style queries | `src/lib/backend.ts`, `src/sync/remote.ts` |
| Plain error messages | map auth error codes (`INVALID_EMAIL_OR_PASSWORD`, `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`, status 0 for "can't reach") | `authErrorMessage` in `src/lib/backend.ts` |
| Content Security Policy | `connect-src` must allow the backend URL | `contentSecurityPolicy()` in `vite.config.ts` |
| Secrets stay out of git | never commit `.secrets/` or `amplify.local.json` | `.gitignore` |
| Local development | `aws amplifygen3 local run` starts the backend and the dev server it trusts | README, CLAUDE.md |
| Deploys | `aws amplifygen3 deploy` to preview first; production only on the owner's yes | README, CLAUDE.md |
| Cost | Gen 3 runs on the free Basic plan | article, README |

## Evidence to add for the submission

The project files above were written by following the skill's references. For the entry, also capture from your own machine:

1. A screenshot of `/plugin` in Claude Code showing **aws-core** installed.
2. The Claude Code session where the **aws-amplify** skill runs `aws amplifygen3 local run` and `aws amplifygen3 deploy` for Kasuwa (a screenshot or exported transcript).
3. The live URL that `deploy` prints.

Save the screenshots in `docs/evidence/` and link them here.
