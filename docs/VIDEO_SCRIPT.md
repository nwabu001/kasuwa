# Kasuwa demo video script (2 minutes 45 seconds)

For the **Amplify Your Ideas** submission, which asks for a demo video under 3 minutes. Record on a phone, or a desktop browser in a phone-sized window, using the live Amplify URL. Before recording: create an account, tap **Try it with sample customers**, set the shop name to something like "Ada Provisions", and add a pay note in Settings.

Speak slowly. Timings are targets; the whole video must stay under 3:00.

---

### 0:00 to 0:15: The hook

**On screen:** a paper notebook with debts written in it, then the Kasuwa logo.

**Say:** "In markets across Nigeria, trade runs on credit. Customers take goods today and pay on Friday. Those debts live in notebooks, and notebooks get lost. This is Kasuwa: a credit book you can talk to."

### 0:15 to 0:35: The problem

**On screen:** the Kasuwa home screen with the sample data.

**Say:** "Traders lose money to forgotten debts, find it awkward to ask customers to pay, and decide who to trust from memory. Ledger apps expect typing and a good connection. A trader at a busy stall has neither."

### 0:35 to 1:10: Say the sale

**On screen:** tap the microphone. Say clearly: *"Mama Ngozi carry 3 bags rice for credit, 45k, she go pay Friday."* Show the card filling in: credit sale, Mama Ngozi, ₦45,000, 3 bags rice, Friday's date. Tap **Save to book**. The customer page opens with the new balance.

**Say:** "I just say what happened, in English or Pidgin. Kasuwa finds the customer, the amount, the goods and the due date, and shows me what it understood before I save. It runs on the phone, so it works with no data."

### 1:10 to 1:30: Payment and offline

**On screen:** turn on airplane mode. On Mama Ngozi's page tap **Record payment**, type "20k", save. Show the balance drop and the sync badge say "Offline: saved on phone". Turn airplane mode off; the badge changes to "Backed up".

**Say:** "Payments are just as quick. Even offline, everything is saved, and it backs up to AWS the moment the phone reconnects."

### 1:30 to 1:55: Who is late, and who to trust

**On screen:** the home dashboard: money owed, overdue, aging bar, the week's chart. Open a customer marked **Watch closely** and show the trust card with its reason and suggested limit. Go to Add, start a new credit for that customer and show the warning.

**Say:** "The dashboard shows who owes me, who is late, and by how long. Kasuwa learns from my own records who pays on time, explains why, and warns me before I give more credit to someone who pays late."

### 1:55 to 2:15: The polite reminder

**On screen:** the Remind tab. Open a late customer, switch between **Gentle** and **Firm**, and between English and Pidgin. Tap **WhatsApp** and show the message ready to send in WhatsApp (do not send it to a real person).

**Say:** "Asking for money is awkward. Kasuwa writes a polite reminder in English or Pidgin, with my shop name and how to pay me, and opens it in my own WhatsApp. The customer hears from me, not from a robot."

### 2:15 to 2:40: How it is built on AWS Amplify

**On screen:** the architecture diagram from the README, then the migration file and the `aws amplifygen3 deploy` output in a terminal, then Claude Code with the aws-amplify skill.

**Say:** "Kasuwa is built on AWS Amplify Gen 3 with the Amplify agent skill: hosting, sign-in, and a managed Postgres database where row level security keeps every trader's book private. The phone works offline first and syncs through the Amplify Data API. It runs on the free Basic plan, so it costs nothing to run."

### 2:40 to 2:45: Close

**On screen:** the logo and the tagline.

**Say:** "Kasuwa. Say the sale. Kasuwa keeps the book."

---

## Recording tips

- Use the sample customers so no real person's name or number appears.
- If speech recognition mishears, that is fine to show: fix the field and save. It shows the confirm step works.
- Keep the phone's screen recording at 1080p or higher; add captions, because judges may watch without sound.
