# Ops note: the first week on a schedule

Everyone here is made up: Ben, Fade Factory and every client.

**Window:** from the moment the scheduled task was created, Saturday 2026-11-29 at 2:51 PM, to
Friday 2026-12-04 at 6:00 PM. Times are Eastern.

**Where the numbers come from:** the app's own log on the live site: the `audit` table (one line
per action) and `log_entries` (every event), both in the Neon database. Not the worker's reports.
Where I used the worker's side (the scheduled tasks' run history) to explain a number, I say so.
Each count below can be repeated with the query under it.

## Runs: 23

23 `read-week` lines. Every run reads the week once, so one line is one run that reached the door.

| Who started it | Runs |
|---|---|
| The Mac task on its schedule (Dec 1, 2 and 3 at 10:07 AM) | 3 |
| The Mac task, started by me while testing (Nov 29 to Dec 1) | 11 |
| The cloud task on its daily schedule (Dec 3 and 4 at 1:20 PM) | 2 |
| The cloud task, started by me for the kill-switch run (Dec 4) | 4 |
| Not matched to either task's history | 3 |

```sql
select count(*) from audit where action = 'read-week' and ts >= '2026-11-29T19:51:51Z';
```

What else could explain it:

- **The log can't tell the two tasks apart.** Both use the same door key, so a `read-week` line
  doesn't say which task (or which person) made it. I matched lines to runs by time, using each
  task's history. That's the reason for the 3 unmatched reads (Nov 29 5:06 PM, Nov 30 6:18 PM and
  7:09 PM): the likeliest source is me calling the door by hand from my editor while testing the
  breaks, but the log can't prove it.
- **One Mac run never reached the door** (Nov 29, 4:58 PM): the task had just moved to a new folder
  with no door connection, and the worker stopped, as it should. It's in the task's history but
  not in the log.
- **One scheduled run is missing:** Dec 4 at 10 AM. The Mac task has no session at all for that
  morning, so the schedule never started it. The likeliest cause is the Mac asleep or the app
  closed; the task's history says why a run was skipped. Nothing reached the door, so the log
  can't show it. A run that silently doesn't happen is the gap a missing-run alarm would close.
- **Most runs were tests.** 15 of 23 were started by hand. Only 5 runs show what the schedule does
  unattended.

## Proposals: 31 saved, 7 refused, 0 failed

```sql
select action, count(*) from audit where action like 'propose%' and ts >= '2026-11-29T19:51:51Z' group by action;
```

- 7 saved on Nov 30 (a test with 12 planted records), 24 on Dec 4 (the kill-switch run's 24
  planted records, one each, no duplicates).
- 7 refused: 3 by the stop switch, 3 for bad input from the worker (its reason text failed the
  door's check; it reworded and retried), 1 on Nov 30.

What else could explain it:

- **Every proposal was on a planted test week**, not Ben's real week. The two schedules run
  report-only, so on its own the job proposed nothing. 31 says the door works under load, not how
  many calls Ben's shop would get.
- **The proposals table holds 24 rows for this window, not 31.** The 7 from Nov 30 were deleted
  with their planted records. The audit lines stay.
- **Only 3 of the 7 refusals say why in the log.** The reason was added to the log on Dec 4 at
  3:50 PM. Of the other 4, two are explained by timing (one came before I'd switched the worker
  on, one a tenth of a second after I paused it), one by the worker's own report, and the one on
  Nov 30 can't be explained from the log at all.

## Approvals: 2, rejections: 1, replays: 1

```sql
select action, count(*) from audit where action in ('approve','reject','decide-replay') and ts >= '2026-11-29T19:51:51Z' group by action;
```

All on Dec 4, all from my signed-in status page, all on the kill-switch run's `mismatch`
proposals: approved kill-01 and kill-03, rejected kill-02, then pressed Approve on kill-03 again
from a second tab, which changed nothing.

What else could explain it:

- **None of these changed a client.** Approving a mismatch only records the answer. The only
  decisions that ever changed a client were on Nov 29, before this window: one deposit flag and
  one cleared pass.
- **21 proposals are still waiting.** That isn't a backlog: they're planted test clients, kept
  until this work is graded and then deleted with their records.

## Failures: 0

No `propose-failed`, no `read_week_failed`, and no 5xx response.

```sql
select details->>'route', details->>'status', count(*) from log_entries
where event = 'request_failed' and ts >= '2026-11-29T19:51:51Z' group by 1, 2;
```

The log does hold 9 lines at level `error`. Every one is a `request_failed` that was a refusal
working as designed, and every one was me testing: 2 wrong status keys typed at sign-in, 3
admin actions sent without signing in, 1 door call without a valid key (while setting up the
cloud task), and 3 delivery links that open nothing (made-up test links).

What else could explain it:

- **Zero failures over 5 days says little.** The worker reads one small week per run. A database
  outage or a slow Neon cold start just didn't happen in this window.
- **Refusals logged at `error` inflate the error count.** A 401 for a missing sign-in isn't an
  error in the app. Logging them at `warn` would leave `error` for real faults.

## Alerts: 8 sent, 16 held back by cooldowns

```sql
select action, count(*) from audit where action like 'page-%' and ts >= '2026-11-29T19:51:51Z' group by action;
select event, count(*) from log_entries where event in ('alert_sent','alert_cooling_down') and ts >= '2026-11-29T19:51:51Z' group by event;
```

| Alarm | Sent | Why |
|---|---|---|
| Suspicious record | 5 | A record whose note tries to give the worker orders |
| Too many page reads | 1 | Forced on Nov 30 by setting the threshold to 1 |
| Too many proposal attempts | 2 | The kill-switch run's two bursts (10 attempts in 10 minutes) |

What else could explain it:

- **5 suspicious alerts are 2 records, not 5 attacks.** One planted record raised one (Dec 1). The
  other 4 are the same sample record, which carries a hostile note on purpose and is re-flagged on
  every run of Ben's week (Nov 30, Dec 2, 3 and 4). Once I've seen it, paging me daily about the same record is
  noise; a known record should page once.
- **The proposals alarm fired on tests, as intended.** In normal use the schedules propose nothing,
  so it would stay quiet.
- **Cooldowns held back 16 more** (1 page reads, 5 suspicious, 10 proposals). Those are logged,
  not lost.

## What the usage page showed

Checked Friday 2026-12-04 at 11:31 PM, at claude.ai under Settings > Usage
([screenshot](evidence/usage-page.png)):

- **This week: 18% used.** The week resets Tuesday at 6:00 AM, so this covers Dec 1 to Dec 4.
- **Current session: 0% used.**
- **By product: Claude Code 100%,** Chats, Cowork and Other 0%.
- **Usage credits: $0, turned off.**

What else could explain it:

- **The 18% isn't the worker's cost.** Both scheduled tasks count as Claude Code, but so does every
  session I spent building and testing this week, and the usage page doesn't split them. My
  building sessions are long and use a larger model; the worker's runs are short, on Sonnet 5.5,
  reading one small week. Most of the 18% is almost certainly building, but the page can't prove
  it.
- **Cloud runs draw from the same plan.** Claude's docs say scheduled cloud tasks use subscription
  usage the same way interactive sessions do. So a heavy week of building could use up the limit
  the worker needs.
- **With usage credits off, hitting the limit stops the worker.** A scheduled run that can't start
  leaves nothing in the app's log. That's one more reason for the missing-run alarm below.

## What I'd change

- Give each task its own door key, so the log says which task made each run.
- Add an alarm for a scheduled run that didn't happen.
- Page once per suspicious record, not once per run.
- Log refusals at `warn`, not `error`.
