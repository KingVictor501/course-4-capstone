# What the Digest saves, and what it costs

Everyone here is made up: Ben, Fade Factory and every client. Every figure below is either measured (and says by whom, on what) or an assumption (and says so). The projection is mine, built from two timings of my own.

## The before number

Reviewing one week of the sample data by hand took me **about 29 minutes** for **about 67 appointments**. That is about 0.43 minutes, or 26 seconds, an appointment. Counting was quick. Most of the time went to the clients with two or more no-shows: going back through 6 to 12 months of each one's history before deciding on a deposit, and writing a note on each appointment worth mentioning. It is in [scoping.md](scoping.md).

Units: minutes per weekly review of one week. How often the chore comes around: once a week, about 50 weeks a year (my guess: Ben takes a couple of weeks off, and I haven't asked a real shop owner).

## The after number

On Dec 14 I timed one real review of the same week (2026-11-17): I read the worker's report and Ben's review page and decided yes or no on each suggestion, without pressing any button. It took **about 6 minutes**. The worker itself took 49 seconds to run, but it runs unattended, so that time is not mine and I don't count it.

The review set aside **1 record** for a person (the page says "1 record had its text withheld"). I add a set-aside at my by-hand pace, 0.43 minutes, because a person still has to look at it:

| | Minutes |
|---|---|
| Reading the report and the review, deciding (timed once) | 6.00 |
| 1 record set aside, at my by-hand pace (1 x 0.43) | 0.43 |
| **After, for the week** | **6.43** |

## The projection

Before minus after is one round's saving, and the chore comes around about 50 times a year:

- 29 - 6.43 = **22.57 minutes saved a week**, about 78% of the round.
- 22.57 x 50 weeks = 1,128 minutes, about **18.8 hours a year**.

## The ops numbers

From the app's own log, counted from the database and not from the worker's reports. The window is the same as in [ops-note.md](ops-note.md): from the moment the scheduled task was created, Nov 29 at 2:51 PM, to Dec 14, about 5:15 PM (Eastern). The ops note has the first week's counts and the queries; these are the same counts brought up to today.

- **Runs: 25** `read-week` lines (it was 23 on Dec 4). Seven match a schedule (the cloud task and the Mac task at their daily times, 5 by Dec 4 plus 2 on Dec 14), 15 I started by hand while testing, and 3 match neither task's history. But: no run reached the door between Dec 4 and Dec 14. The log can't say why, because a run that never reaches the door leaves no line; only the tasks' own run history would show it. So the week of scheduled runs the job needs is only just restarting.
- **Proposals: 31 saved, 7 refused, 0 failed.** Unchanged since Dec 4. But: all 31 came from planted test weeks, and both schedules run report-only, so they say nothing about how many calls a real week would produce.
- **Approvals: 2. Rejections: 1. Replays: 1** (a second tap on the same decision, logged and ignored). But: all three decisions were on the planted Dec 4 test week, so they show the approval page working, not Ben's workload.
- **Alerts: 9 sent, 17 held back by cooldowns** (it was 8 and 16). Six of the 9 were for a suspicious record. But: that is the same planted sample record re-flagged on every run, so it is 2 records, not 6 attacks.
- **Deliveries: 6 made** and the count line reads Sent 6, Opened 1, Acted 1, with 3 of the 6 marked test. But: the one open and the one answer are my own taps, because Ben doesn't exist.

## The accuracy line

Of the 6 proposals I have decided (4 approved, 2 turned down), I rejected 2 and changed 0 (I can't edit a proposal, only approve or reject). That counts **disagreement, not who was right**: a rejection can mean the worker was wrong, or that I judged a made-up client differently. Six is too few to read anything into, and all six were planted cases or tests.

## The claim

If Ben's weeks look like my sample week, the Digest cuts his Sunday-night review from about 29 minutes to about 6.4 and saves about 22.6 minutes a week, roughly 19 hours a year, assuming I'm not Ben, my made-up data is cleaner than a real shop's, and one week timed once is a small sample.

- **What survives if the assumptions are off:** the saving doesn't disappear unless reading the review takes nearly as long as doing it by hand. If my "after" were twice as long (about 13 minutes), the saving would still be about 16 minutes a week, or 13 hours a year.
- **How I'd check it with a real business:** have a real owner time their own Sunday review by hand once, then give them the worker's review for four weeks and time each one, counting how many suggestions they reject.
- **What would make this same build worth an hour a week:** at this share, a round of about 77 minutes by hand, or about 2.7 rounds of this size every week. So it's longer rounds (a busier shop) or more often (a daily review would save about 1.9 hours a week), not a bigger share.
