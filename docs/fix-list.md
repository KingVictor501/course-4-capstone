# Fix list

Everyone here is made up: Ben, Fade Factory and every client. One line per open item, with the day
it closes.

## Open

- **"Sign in" shows on Ben's page. Closes 2026-12-15, with the answer buttons.**
  Ben's private page (`/d`) sits inside the site's shared layout, so its header shows a "Sign in"
  link at the top right. Ben has no account: that link is the builder's login. It makes his private
  page look like something he's meant to sign in to. The fix isn't one line. The header lives in
  the shared layout, so hiding it on `/d` means moving the delivery page into its own layout group
  that has no header. I'll do it in the same change as the answer buttons, since that change
  touches the same page.

## Closed

Nothing yet.
