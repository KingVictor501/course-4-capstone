# What the Digest saves, and what it costs

Everyone here is made up: Ben, Fade Factory and every client. Every figure below is either measured
(and says where) or an assumption (and says so). The projection is mine, built from one measured
number.

## The measured number

Reviewing one week of the sample data by hand took me **about 29 minutes** (about 67 appointments).
Counting was quick. Most of the time went to the clients with two or more no-shows: going back through
6 to 12 months of each one's history before deciding on a deposit, and writing a note on each
appointment worth mentioning. That is the "before". It is in [scoping.md](scoping.md).

## The projection

The worker does the counting, the history look-backs and the drafting. What is left for a person is
reading the review and answering the one or two approvals a week.

| | Minutes per week |
|---|---|
| Before: the review by hand (measured) | 29 |
| After: reading the review (assumed) | 5 |
| After: one or two approvals, about 2 minutes each (assumed) | 4 |
| After, in total (assumed) | 9 |
| **Saved per week** | **20** |

Over a year of 50 open weeks, that is 1,000 minutes, about **16.7 hours**. If the "after" turns out
to be 6 minutes the saving is 23 a week (19.2 hours a year); if it is 12 it is 17 a week (14.2 hours).
So the projection is **between 14 and 19 hours a year**, with 17 as the middle.

## The assumptions

1. **A typical week looks like the sample week I timed.** A busier week takes longer by hand and
   longer to read, so the saving would not shrink much, but I haven't tested one.
2. **Reading the review takes about 5 minutes and each approval about 2.** I have not timed the
   "after" yet; these are estimates, and they are the weakest part of the projection.
3. **One or two approvals a week.** All 31 proposals in the first week came from planted test
   weeks (a 12-record test and the 24-record kill-switch run), and the two schedules run report-only,
   so they say nothing about how many calls Ben's real week would produce. One or two is my estimate
   of a normal week.
4. **The review is right.** The saving only counts if I don't have to redo the counting. Until a few
   weeks of reviews have matched my own hand count, I still check each one first, so the first weeks
   save less than the projection.
5. **50 open weeks a year**, allowing two closed weeks.
6. **My time only.** The projection counts the minutes I spend, not Ben's, and puts no price on them.

## What it costs to run: the ops numbers alongside

From the app's own log for the first week on a schedule (Nov 29 to Dec 4), counted from the database
and not from the worker's reports ([ops-note.md](ops-note.md) has each count and how to repeat it):

- **23 runs** that reached the door: 5 on the schedule, 15 started by hand while testing, and 3 that
  matched neither task's history.
- **31 proposals saved, 7 refused, 0 failed.** Of the 7 refusals, 3 were the stop switch doing its
  job, 3 were the worker's reason text failing the door's check (it reworded and retried), and 1
  can't be explained from the log.
- **2 approvals, 1 rejection, 1 replay.** No write happened without a yes.
- **8 alerts sent** (16 more held back by cooldowns): 5 for a suspicious record (really 2 records;
  one is a planted hostile note re-flagged on every run), 2 for bursts of proposals during the
  kill-switch run, and 1 forced on purpose to test the alarm.
- **The usage page showed 18% of the week's allowance used** by everything on my plan that week. It
  does not split the worker from my building sessions, so it can't tell me what the worker alone
  costs.

## What I can't say yet

- **What one run costs.** The usage page doesn't split it out, so I have no per-run figure.
- **What the "after" really is.** I haven't timed it. When I do, the table above gets a measured row
  in place of the assumed ones.
- **What my time building this was worth.** The build took many hours; the saving is a year-long
  payback, not an immediate one.
