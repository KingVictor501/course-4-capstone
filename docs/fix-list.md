# Fix list

Everyone here is made up: Ben, Fade Factory and every client. One line per open item, with the day
it closes.

## Open

Nothing open.

## Closed

- **"Sign in" showed on Ben's page. Closed 2026-12-15.**
  Ben's private page (`/d`) sat under the site's shared layout, whose header carried a "Sign in" link
  (the builder's login) and a menu. Ben has no account, so it made his page look like something he
  was meant to sign in to. The header no longer lives in the shared layout: the status pages, the
  login page, the home page and the 401 page add it themselves, and Ben's page doesn't. I first planned
  to move his page into its own layout group, but a nested layout can't remove its parent's header,
  so that would have meant moving every other page and breaking 34 file references. Opt-in was
  smaller. A test fails if the header returns to the root layout or onto Ben's page. Checked in a
  production build: Ben's page renders no links at all.
