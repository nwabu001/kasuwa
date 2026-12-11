# Kasuwa: a credit book you can talk to, built on AWS Amplify Gen 3

> Draft for the Amplify Your Ideas submission. Suggested tag: **#social-good** (or #commercial-potential). Lines in [square brackets] are for you to fill in with your own experience before publishing. About 1,000 words.

## Overview

Kasuwa means "market" in Hausa. It is a voice-first credit book for market traders. A trader taps the microphone and says, in English or Nigerian Pidgin, *"Mama Ngozi carry 3 bags rice for credit, 45k, she go pay Friday"*. Kasuwa picks out the customer, the amount, the goods and the due date, shows what it understood, and saves it with one tap. From there it keeps the whole book: who owes what, who is late and by how many days, what came in this week, and a trust signal for each customer built from how they have paid before. When money is late, Kasuwa writes a polite reminder in English or Pidgin and opens it in the trader's own WhatsApp.

It is a Progressive Web App built with React, TypeScript and Vite, hosted on AWS Amplify Gen 3, with Amplify's managed Postgres, sign-in and Data API behind it. It works fully offline and backs up when the phone reconnects.

## The problem

In markets across Nigeria and West Africa, credit is how trade works. Regular customers take goods today and pay on Friday, at month end, or "when market sell". Those debts are written in exercise books, typed into phone notes, or simply remembered. [Add a sentence about a trader you know, or what you have seen in a market near you.]

That system leaks money. Pages get lost or wet. Two people remember a debt differently. Asking a good customer to pay feels rude, so traders wait until the debt is old and hard to collect. And every day traders decide who to trust with more goods, with nothing but memory to go on.

Generic ledger and accounting apps have not fixed this, for three reasons. They expect forms, and a trader with goods in both hands cannot type a form. They assume English and accounting words, not "she go pay Friday". And they need a connection, which is expensive and patchy inside a market hall.

## How I built it

I built Kasuwa with Claude Code and the **aws-amplify** skill from the Agent Toolkit for AWS. The skill set the shape of the backend before I wrote any code: Amplify Gen 3, an `amplify.jsonc` with a deploy block for the Vite app, email and password sign-in, and the schema as SQL migrations. One rule from the skill changed how I think about backends: *a table's migration also grants it, enables row level security and adds its policies*. Every Kasuwa table is private to its owner by default, enforced by Postgres itself. Even if the app had a bug, one trader could not read another's book. I proved it with tests that run the real migration against an in-process Postgres (PGlite) and try to read and write as a second user.

The phone keeps the working copy of the book in IndexedDB. Every change gets a client-generated id, an edit time and a "dirty" flag. A small sync engine pushes dirty rows to the Amplify Data API and pulls anything changed on the server since the last sync. The newest edit wins, both on the phone and in the database, where a trigger refuses an update older than the stored row.

## The "aha" moment

My first plan was to send each spoken sentence to a large language model. Then I looked at where Kasuwa would be used: a market with weak signal, on a cheap Android phone, by someone who pays for every megabyte. An AI call per sale would fail offline, cost money every time, and send each customer's debt to a server.

The aha moment was that traders do not say random things. They say the same few shapes again and again: who, how much, what, and when. So I wrote a parser that runs on the phone and understands those shapes: `45k`, `45,000`, `forty-five thousand`, `2 bags at 5k each`; "carry for credit", "go pay", "don pay", "bring 5k come"; Mama, Alhaji, Iya and Oga before a name; "Friday", "month end" and "next week" as due dates. It matches names already in the book, so "Mama Ngozi" and "Mama Ngozy" are the same customer. And it reports what it missed, so the app asks "How much?" instead of guessing. It has 27 tests and works with no data at all.

## A tip for other builders

Install the Amplify agent skill before you write your first migration, and let it review your access rules. In Claude Code it is two commands:

```
/plugin install aws-core@claude-plugins-official
/reload-plugins
```

Then test your row level security the way an attacker would. PGlite runs real Postgres inside your test runner, so you can sign in as user B and check that user A's rows return nothing. It takes a few minutes and catches the mistakes that matter most.

## Lessons learned

- **Offline first is a data model, not a feature.** Client ids, edit times and soft deletes had to be there from the first table. Adding them later would have meant rewriting everything.
- **Design for the person's hands.** The microphone sits in the middle of the bottom bar, every button is at least 48 pixels, and the most important number on the home screen is the one a trader cares about: money owed to them.
- **Politeness is a product feature.** Reminders come in a gentle and a firm tone, in English or Pidgin, and are sent from the trader's own WhatsApp, so the customer hears from someone they know, not from a robot.
- **Trust should be explainable.** Kasuwa's trust level always says why: "From 6 past credit sales: 5 paid on time, 1 late."

[Add one lesson from your own build: something that surprised you or that you would do differently.]

## What it costs to run

Kasuwa runs on the free AWS Amplify **Basic plan**, so it costs **$0 a month** to run for the hackathon. The Basic plan pauses a resource when it reaches its monthly allowance instead of charging. The parser runs on the phone, so there is no AI cost per sale, and reminders go through the trader's own WhatsApp or SMS, so there is no messaging cost either. Each trader's data is a few kilobytes a month, so one free backend holds a great many books.

## What is next

Supplier credit (what the trader owes their wholesaler), reminders on a schedule the trader approves, shared books for stalls with more than one seller, and an optional Amazon Bedrock fallback for sentences that mix Yoruba, Hausa or Igbo words.

[Live app: your Amplify URL] · [Code: your GitHub repository]
