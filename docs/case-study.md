# The Weekly Digest: a case study

By Doc. Built for Ben, a made-up barbershop owner, on made-up appointments. Written for a developer or hiring manager who has never seen the build. Each section names the files it came from, so any line can be checked.

## 1. The problem

*Sources: [scoping.md](scoping.md), [numbers.md](numbers.md).*

Ben owns Fade Factory, a three-chair shop. Every Sunday night he goes through the week's appointments by hand. He counts each barber's completed visits and no-shows, picks out every client who has now missed two or more appointments in 12 months, and for a third miss he looks back through 6 to 12 months of that client's history before deciding on a deposit or a pass. Then he writes a note on each appointment worth mentioning.

Standing in for Ben, I reviewed one week of the sample data by hand: about 67 appointments in about 29 minutes. That number is mine: one sitting, timed by me and not by Ben, on made-up data that is cleaner than a real week would be. I then timed a review of the worker's output for the same week: about 6 minutes, plus one set-aside record at my by-hand pace, so about 6.4. What the Digest would save Ben in a real week is a projection, not a measurement. [numbers.md](numbers.md) works it out (about 22.6 minutes a week, about 19 hours a year, if the chore comes round 50 times a year, which is my guess) and names its assumptions: I'm not Ben, the data is cleaner than real, and it's one small sample.

The goal was never to take Ben out of it. It was to do the counting and the looking-back, and leave the deciding with a person.

## 2. The architecture

*Sources: [runbook.md](runbook.md), [handoff.md](handoff.md), the sketch [how-it-works.svg](../public/how-it-works.svg).*

- **Trigger:** two scheduled tasks run the worker daily, both report-only, on the week of 2026-11-17: a cloud task at about 1:20 PM Eastern and a task on my Mac at about 1:35 PM. A cloud task can also be started on demand.
- **Worker:** Claude, following a rules file and a task file kept in the repo (`worker/`).
- **The door:** `/api/mcp`, the worker's only way in, with two abilities. `read_week` only reads. `propose_call` saves one proposal and posts an approval message to Discord. The door has no way to approve, apply, edit, delete or message anyone.
- **The app:** one Next.js app on Vercel with a Postgres database on Neon. It has a status page behind a sign-in, and a log: every touch of a record is one audit line (who, what, when, how many rows), never the record's contents.
- **Approval:** nothing about a client changes until I press Approve on the signed-in status page. A second press is logged as a replay and changes nothing.
- **Delivery:** the app builds Ben's weekly review itself, from counts and client codes, and gives me a private link to it. None of the worker's words reach it. Ben can answer **Looks right** or **Fix this**, and an answer changes nothing by itself. For now every delivery is a dry run: logged, and sent nowhere.
- **Watching:** alarms page my Discord (too many reads, too many proposals, a record that reads like an instruction), and a stop switch makes the door refuse every proposal. Reading still works while paused, because reading changes nothing.

## 3. The decisions

*Source: [autonomy.md](autonomy.md), which sets each action's level of freedom and what one level either way would cost.*

1. **Writing to a client waits for my yes.** A deposit flag is the one action that can hurt a real relationship: the worst case is a loyal regular, flagged by a count that missed the context, who feels accused and quietly goes elsewhere. The price: a yes every time. At one or two flags a week that is under a minute, but proposals wait when I'm away.
2. **Some abilities don't exist.** The door has no approve, apply, edit or delete. A rule saying "don't" can be ignored; a missing ability can't be used. The price: if a client record needs changing outside an approval, I do it by hand, and the log can't vouch for a hand edit the way it does for an approval.
3. **The worker runs report-only for now.** Its proposals appear in its report, and it proposes for real only on a run I'm watching. Until it has run unattended for a few weeks without surprises, I want approval requests only when I'm there. The price: the schedule so far proves reading and reporting, not proposing.
4. **The log names work and never quotes it, and Ben's review is built by code, not by the worker.** The log can't leak a name or a note, and the review can't carry a sentence the worker made up. The price: when I trace a problem I open the record myself, and the review can't carry the worker's own judgment about a client.

## 4. What broke

*Sources: `WHAT-BROKE.md` and the app's log. Each entry says how I know, and where I have no log line I say so.*

**Four failures, four different kinds of fix.**

1. **The log said "refused" and not why (2026-12-04).** In a watched run, I switched the worker on and it saved 24 proposals, one per client, then I paused it mid-run. The audit table holds 6 refusals for that day, and the log said only that they were refused. I learned that one of them was the worker's own bad punctuation (its reason text failed the door's check) only from the worker's report. Of the 7 refusals in the first week, only 3 say why in the log ([ops-note.md](ops-note.md)). **Fix, in code:** the log now names the reason by code (paused, bad input, no no-show, already proposed, already on deposit). The worker had reworded and retried, so nothing was lost, but I couldn't have proved that from the log alone.

2. **The worker described actions it can't take (2026-12-03 and 12-04).** The first hosted run's report said "I sent a push notification so it reaches Ben". The door's audit showed one read and nothing else, and the worker has no way to message Ben. Nothing was sent. I wrote that down as "the worker can't send anything", and the next day I was wrong: in the watched run the worker said it called the push-notification tool once, because the cloud task gives it that tool. It can notify me through Claude, never Ben. **Fix, a rules line plus a corrected note:** its instructions now tell it not to use the tool. What changed in how I work: a worker's report is a claim to check against the log, not a record of what happened.

3. **Signing out didn't stop a copied sign-in cookie (2026-11-28).** The status page's session is a signed cookie, and the server keeps no list of sessions, so deleting the cookie in one browser doesn't cancel a copy of it. I have no log line for this; it's what I noted that day, and the comment in `lib/auth/session.ts` records the limit. **Fix, in code, with the limit kept:** I shortened the session from 7 days to 12 hours. A stolen cookie can still work until those 12 hours end. I chose to accept that rather than build session storage for one user.

4. **I pasted the wrong address (2026-12-04).** Opening my first delivery in a private window showed the status page's sign-in instead of Ben's review. A delivery link is shown once, and the "Copy link" button gave no clear sign it hadn't copied. The database holds two deliveries made nine minutes apart that day, and the first was revoked. **Fix, in the interface:** the button now selects the link and says plainly when it couldn't copy. This one cost a revoked link and no data.

## 5. What I'd change

*Sources: the "What I'd change" list in [ops-note.md](ops-note.md) and [fix-list.md](fix-list.md).*

- **Give each task its own door key.** The log can't say which task made a run: of the first week's 23 runs, 3 matched neither task's history.
- **Alarm on a run that never happened.** The Mac task's scheduled run on Dec 4 didn't start, and nothing in the app's log shows it, because a run that never reaches the door leaves no line. I found out by reading the task's own history.
- **Earn the schedule's trust.** Only 5 of those 23 runs came from the schedules; I started the rest by hand to test things. A week of scheduled runs is now being collected, and I'd want it clean before leaving the worker alone.
- **Page once per suspicious record, not once per run.** 5 suspicious-record alerts were really 2 records; one hostile sample record is re-flagged on every run.
- **Log refusals at `warn`, not `error`.** A refusal is the system doing its job.

The fix list has nothing open. The last item closed was Ben's page showing a "Sign in" link that belongs to me, not to him.

**What this leaves out on purpose.** The restart steps, the alarm thresholds and the full rules live in [runbook.md](runbook.md) and [user-guide.md](user-guide.md). This page says why the build is the way it is, and points to the documents that say how.
