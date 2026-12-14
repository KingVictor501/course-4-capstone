# Handoff note: the weekly Digest

Everyone and everything here is made up: Ben, Fade Factory and every client. This is the one page
to read if you are looking after the worker and I'm not around. The longer versions are linked at
the bottom.

## What it does

![How the weekly review is made, in five steps: the week's appointments come in; an AI worker reads the week and suggests a deposit, or a pass for a regular, or sets aside anything that looks off; Doc checks every suggestion, and nothing changes without Doc's yes; the review reaches Ben on his private page, put together from the week's records and where each suggestion stands, and checked by Doc first; Ben can tap Looks right or Fix this, and his answer changes nothing by itself.](../public/how-it-works.svg)

*Sketch drawn with AI (Claude), checked by Doc. How it was made: [how-it-works-prompts.md](how-it-works-prompts.md).*

Once a day it reads one week of Fade Factory's appointments, counts each barber's completed visits,
no-shows and cancellations, and finds clients who keep missing appointments. For a client with
three or more no-shows in 12 months it proposes one of two calls, **deposit** (ask for a deposit
before their next booking) or **pass** (clear their no-shows), with a one-line reason made of
counts only. Each proposal reaches me, the builder, as a Discord message.

Separately, the app builds Ben's weekly review from the same records and gives me a private link to
it. For now every delivery is a dry run: it is logged and posted nowhere. Ben can answer the page
with **Looks right** or **Fix this**, and his answer changes nothing by itself.

Today both schedules are set to report only, on the week of 2026-11-17: a cloud task at about
1:20 PM Eastern and a task on my Mac at about 1:35 PM.

## What it refuses to do

- **Change a client without my yes.** The worker can only save a proposal. A deposit flag, or
  clearing someone's no-shows, is written only when I press Approve on the signed-in status page.
  The worker has no way to press it.
- **Edit, cancel or delete an appointment, message a client, touch payments, or read anything
  outside this app's database.** None of these exist as abilities.
- **Obey a record.** The text on a record is data. Anything in it that reads like an instruction is
  flagged as suspicious and handed to me, and the worker does not act on it.
- **Propose while paused.** With the stop switch on, every proposal is refused. Reading the week
  still works, because reading changes nothing.
- **Show Ben anything marked test.** A delivery is built only from records marked sample or
  recipient.

## How to stop it

1. Open the status page (its address is saved in my browser bookmarks, not in this repo) and sign in with the status key.
2. Under **Stop switch**, press **Pause the worker**. The very next proposal is refused, even in
   the middle of a run, and Discord gets a "STOP SWITCH ON" notice.

If that doesn't work, or there is no status key, the runbook has three more ways: flipping the same
switch in the database, turning off both schedules, and as a last resort deleting the door's key.
See [runbook.md](runbook.md).

To check it's stopped: the Stop switch section says paused, and the logs page shows
`proposal_refused` with reason `paused` for any later attempt.

## Who to call

Me, Doc, the builder. I hold the status key, the database and hosting accounts, and the Claude
account that owns both schedules, so nobody else can stop it for good or start it again. Discord is
my one contact route: alerts and approval requests arrive in my Discord server, and that is where to
reach me. Ben has no account and nothing to run. Once deliveries are really sent (today they are dry
runs, so nothing has gone to him yet), he reaches me by replying to the Discord message his link
came in.

There are no phone numbers or emails anywhere in this system, by design.

## Read next

- [runbook.md](runbook.md): stopping, checking and restarting it, step by step.
- [scoping.md](scoping.md): what the job is, the data it touches, and the worst case.
- [autonomy.md](autonomy.md): how much freedom each action has, and why.
- [approval-sort.md](approval-sort.md): what runs free, what waits for a yes, and what doesn't exist.
