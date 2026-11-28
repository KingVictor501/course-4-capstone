# Weekly Digest

A worker that does one recurring job for one person: every week it turns a barbershop's
appointments into one review for the owner, and proposes which clients should leave a deposit
before their next booking. Writing a deposit flag waits for a person's yes.

Everything here runs on made-up data. The person (Ben, the owner of Fade Factory), the shop, the
clients and every appointment are fictional.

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
