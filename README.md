# Weekly Digest

A worker that does one recurring job for one person: every week it turns a barbershop's
appointments into one review for the owner, and proposes which clients should leave a deposit
before their next booking. Writing a deposit flag waits for a person's yes.

Everything here runs on made-up data. The person (Ben, the owner of Fade Factory), the shop, the
clients and every appointment are fictional.

![An illustration of a made-up three-chair barbershop at dusk: three green barber chairs facing a long mirror, with an open appointment book and a pen on a wooden counter in the foreground.](docs/images/fade-factory-illustration.png)

*The label is on the picture itself: made with AI (ChatGPT) on Dec 14, 2026, checked by Doc. It is an
illustration of a made-up barbershop, not a photo, and shows no real shop or person. It is
decorative: nothing in the app reads or uses it.*

<details>
<summary>The prompt that made it</summary>

A warm, friendly illustration of a small, made-up three-chair barbershop in the early evening:
three classic barber chairs in a row facing a long mirror, a wooden counter near the front with an
open paper appointment book and a pen, a wall clock, potted plants, and soft warm light through a
front window. No people. Flat, clean illustration style, muted deep green, cream and warm wood
tones, 16:9. No text, letters, numbers, logos or signs anywhere in the image.

</details>

- **What it does and why:** [docs/scoping.md](docs/scoping.md)
- **Live address:** https://course-4-capstone.vercel.app

## Run it on your computer

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your own values (never commit `.env.local`).
3. `npm run db:migrate` to create the tables in your database.
4. `npm run dev`, then open http://localhost:3000

## Checks

- `npm test` runs the automated tests.
- `npm run typecheck` checks the TypeScript.

## The status page and its sign-in

The status page (`/admin/status`, with the full logs at `/admin/logs`) shows the worker's audit
lines and how many records carry each mark. A browser that isn't signed in gets a `401` and one
plain line: "Sign in to see this page." Nothing is read until the sign-in check passes.

How the key reaches the page:

- **Where it's created:** `STATUS_KEY` is a long random value made on my computer and saved only
  in `.env.local` (for local use) and in Vercel's settings (for the live site, as a Secret). The
  two are different. It is never in the code or in git.
- **How it travels:** I type it into the sign-in box at `/login`. It is sent once, in the body of
  a POST over HTTPS. It never rides in a link, and the sign-in logs only whether it worked.
- **Where it's stored:** the server compares it with its own copy (in constant time) and forgets
  it. The browser keeps no key, only a signed "signed in" cookie that is `HttpOnly` (page scripts
  can't read it), `Secure` (HTTPS only on the live site) and `SameSite=Lax`. It expires after 12
  hours. Log out deletes the cookie in that browser at once. The server keeps no list of sessions,
  so a copy of the cookie would still work until its 12 hours are up; the short life is the limit.
- **What can read it:** the cookie can't be forged without `SESSION_SECRET`, which lives in the
  same two places as the key. Anyone who can open the Vercel project's settings can reach the
  server's copy of the key; Secret values can't be shown again in the dashboard once saved.
- Wrong keys are limited to 30 tries per 15 minutes per address.

## Ben's delivery

The status page's **Deliveries** section makes one week's review for Ben (made up) and shows its
private link once. Each delivery is a dry run for now: it is logged as `sent (dry run)` with where
it would have gone, and posted nowhere. Ben opens the link at `/d`, a page that shows that one
delivery and nothing else. A link that is wrong, expired (after 90 days) or revoked opens nothing
and gets the same plain message. The review is built by the app from records marked sample or
recipient, never test, and holds no notes, prices or spend.

How the key reaches the page:

- **Where it's created:** on the server, from a secure random source, when I press **Make a
  delivery (dry run)**. Only its SHA-256 fingerprint is saved in the database, never the key.
- **How it travels:** it's shown to me once on the status page (the answer is never cached). The
  link carries it after the `#` (`/d#<key>`), and a browser never sends that part to a server, so
  it never appears in a server or Vercel log. Ben's page reads it in the browser and sends it in the
  body of one HTTPS request to `/api/delivery/open`.
- **Where it's stored:** nowhere on the server. Ben's browser keeps it only as part of the link
  (its history or a bookmark).
- **What can read it:** anyone who holds the link can open that one delivery, so the link expires,
  can be revoked, and should never be pasted into a chat. The page tells search engines not to list
  it and the browser never to pass its address on. Wrong links are limited to 30 tries per 15
  minutes per address.

### What Ben can answer

Under the review, Ben has two buttons: **Looks right** and **Fix this**. Fix this opens a box,
"What should change?", and won't send until it has words (up to 500 characters of plain text).

- **One answer per delivery.** The database allows one answer row per delivery, so a second tap,
  an old tab or two taps at once can't replace the first. A later tap changes nothing, is logged as
  `delivery-answer-replay-ignored`, and the page tells Ben which answer stands.
- **An answer changes nothing on its own.** It writes to its own table and nothing else. It never
  touches an appointment, a proposal or a client flag, and approves nothing. A guard test fails if
  the answer code mentions any of those.
- **Where the note goes.** Fix this's words are stored in `delivery_answers` and shown only on the
  signed-in status page, under **Notes from Ben**, as plain text with a **Done** button. The
  worker's door never imports that code (a guard test checks), so the worker can't read a note.
  Logs and audit lines say "note queued", never the words.
- **I'm told.** When the first answer arrives, a Discord message tells me which delivery and which
  button, and that a note is waiting. It is built from the delivery's number and the button only, so
  it can't carry the note or Ben's link.
- **The opened line.** Each page load writes exactly one audit line, decided before it is written:
  `delivery-opened` (Ben), `delivery-viewed-by-builder` (my own signed-in browser) or
  `delivery-preview-ignored` (a known link previewer, such as Slack or Discord's, which is given
  nothing but the plain refusal). The status page's count line, **Sent · Opened · Acted**, counts
  deliveries (not lines) from the audit table.
- **Test deliveries.** A tick-box on the Make button marks a delivery as my own test. Every log
  line about it says `test: true`, and it is shown as a test on the status page.

Known limits: the previewer list is a fixed list of names, so a previewer that isn't on it would
count as an open; and a private window can't be told apart from Ben's browser, which is what the
test tick-box is for. The line "reviewed by" describes a habit, not something the page enforces.
