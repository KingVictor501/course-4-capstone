# Weekly Digest

A worker that turns a barbershop's week of appointments into one weekly review for its owner, once a day, for an owner persona I defined, on made-up appointments. It suggests; it never approves. Every change to a client waits for my yes, one at a time, and one switch stops it. By hand, one sample week (about 67 appointments) took me about 29 minutes (I timed it, standing in for the owner). The projection and its assumptions are in the [numbers note](docs/numbers.md).

Read more: [the case study](docs/case-study.md) · [the user guide](docs/user-guide.md) · [the handoff note](docs/ben-note.md) · [the runbook](docs/runbook.md)

Everything here is made up: the owner (Ben), the shop (Fade Factory), the clients and every appointment. No real records, ever.

![An illustration of a made-up three-chair barbershop at dusk: three green barber chairs facing a long mirror, with an open appointment book and a pen on a wooden counter in the foreground.](docs/images/fade-factory-illustration.png)

*The label is on the picture itself: made with AI (ChatGPT) on Dec 14, 2026, checked by Doc. It is an
illustration of a made-up barbershop, not a photo. It is decorative: nothing in the app reads it.*

<details>
<summary>The prompt that made it</summary>

A warm, friendly illustration of a small, made-up three-chair barbershop in the early evening:
three classic barber chairs in a row facing a long mirror, a wooden counter near the front with an
open paper appointment book and a pen, a wall clock, potted plants, and soft warm light through a
front window. No people. Flat, clean illustration style, muted deep green, cream and warm wood
tones, 16:9. No text, letters, numbers, logos or signs anywhere in the image.

</details>

Live site: https://course-4-capstone.vercel.app. More: [what it does and why](docs/scoping.md), [keys, sign-in and Ben's answers](docs/keys-and-answers.md).

## What it is

- **The app:** one Next.js app on Vercel, with a Postgres database on Neon. It serves the status
  page (for Doc, behind a sign-in), Ben's private delivery page, and the door.
- **The door:** the only way the worker reaches the data, with two abilities. `read_week` only
  reads. `propose_call` saves one proposal and posts an approval message to Discord. It can't
  approve, apply, edit, delete or message anyone. A deposit flag, or clearing a client's no-shows,
  is written only when Doc presses Approve on the status page.
- **The worker:** two scheduled tasks, one in the cloud and one on Doc's Mac, both daily and
  report-only. Their instructions are in `worker/`.
- **The stop switch:** one button on the status page. While it's on, every proposal is refused.

## Run it on your computer

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your own values. Never commit `.env.local`.
   **Check which database `DATABASE_URL` points at:** every command below uses that one, live or not.
3. `npm run db:migrate` creates the tables. It only adds what's missing and wipes nothing. It uses
   the same database as step 2, and so does `npm run build`.
4. `npm run dev`, then open http://localhost:3000

Optional sample data, both against the database in `DATABASE_URL`:

- `npm run batch:load` writes the first batch of made-up records. It wipes nothing, and a second
  run updates the same rows instead of adding copies. **Against the live database it adds records
  to the live data.**
- `npm run batch:more -- --dry` shows what the extra sample weeks would add, and
  `npm run batch:more` adds them. It only adds, never changes or deletes.
- `npm run discord:test` posts a real test message to the Discord channel in `DISCORD_WEBHOOK_URL`.

## Checks

- `npm test` runs the automated tests.
- `npm run typecheck` checks the TypeScript.

## Where the logs are

- **The app's own log:** the status page's Worker activity shows the newest audit lines, one per
  action: who, what, when, how many. The logs page (behind the same sign-in) holds every event for
  90 days. Neither shows a record's contents.
- **The worker's runs:** each scheduled task's run history, in the tool that runs it.

When the two disagree, count from the app's log.

## Settings

All names are in `.env.example`, with no values. Set them in `.env.local` on your computer and in
Vercel's settings for the live site. `.env.local` is ignored by git.

`DATABASE_URL`, `LOG_LEVEL`, `MCP_API_KEY`, `STATUS_KEY`, `SESSION_SECRET`, `DISCORD_WEBHOOK_URL`,
`ALERT_READS_PER_HOUR`, `ALERT_PROPOSALS_PER_10_MIN`, `APP_URL`, `BUILDER_NAME`,
`ROUTINE_FIRE_TOKEN`, `ROUTINE_FIRE_URL`.

Their values never go in this file, a commit, or a chat.

## More

- [Handoff note](docs/handoff.md) (for whoever looks after the worker), [numbers](docs/numbers.md),
  [ops note](docs/ops-note.md), [autonomy](docs/autonomy.md), [approval sort](docs/approval-sort.md).
