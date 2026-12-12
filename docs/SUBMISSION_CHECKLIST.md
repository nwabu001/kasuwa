# Amplify Your Ideas: submission checklist

Hackathon page: https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas

**Deadline: 15 January 2027, 11:59 PM PST** (Saturday 16 January, 8:59 AM in Lagos).

Read the official Rules tab yourself before submitting: eligibility (18 or older, some countries excluded), and anything this list misses.

## Eligibility

- [ ] You are 18 or older and in an eligible country (check the Rules tab).
- [ ] You have a profile on builder.aws.com and have joined the hackathon.

## Required pieces

- [ ] **Amplify skill proof.** The aws-amplify skill installed from the Agent Toolkit for AWS and used to build the app. Screenshots in `docs/evidence/` (see `docs/AMPLIFY_SKILL.md`).
- [ ] **Deployed on AWS Amplify**, on the free tier, at a public URL that stays live through judging.
- [ ] **Code repository** with the code and README, reachable by the judges. The code is on Codeberg (https://codeberg.org/nwabu001/kasuwa), private until you make it public. The rules say "GitHub repo": check with the organisers (Discussion tab) that a public Codeberg link is accepted.
- [ ] **Demo video under 3 minutes** (script: `docs/VIDEO_SCRIPT.md`).
- [ ] **Article of 500 words or more** covering: an overview of the build, the problem, an "aha" moment, a tip or resource, lessons learned, and the cost to run (draft: `docs/ARTICLE.md`).
- [ ] **One category tag**: #social-good or #commercial-potential suit Kasuwa best (others: #workplace-efficiency, #daily-life-enhancement, #personal-expression).
- [ ] **Original work** that has not been published before.

## Before you submit

- [ ] `npm test`, `npm run lint` and `npm run build` pass.
- [ ] On the live URL, on a phone: create an account, record a sale by voice, record a payment offline, reconnect and see it back up, send a reminder to yourself.
- [ ] README has screenshots (`docs/screenshots/`) and the live URL.
- [ ] The article's [square bracket] notes are replaced with your own words.
- [ ] No secrets in the repository (`git log -p | grep -i secret` finds nothing worrying; `.secrets/` is ignored).

## How the entry meets the judging criteria (25% each)

| Criterion | Where Kasuwa shows it |
|---|---|
| Technical innovation and originality, including creative use of Amplify | On-device English/Pidgin parser; offline-first sync over the Amplify Data API; row level security tested against real Postgres; Gen 3 migrations, auth and hosting |
| Craft and execution | Polished mobile-first UI, accessible controls, error handling with plain messages, 59 tests, CI workflow, clear README and docs |
| Usefulness and impact | Solves money lost to forgotten credit for informal traders; free to run; works with no data |
| Creativity and storytelling | Voice in local language, trust explained in plain words, polite reminders from the trader's own WhatsApp |
