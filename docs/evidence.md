# Evidence

Everyone here is made up: Ben, Fade Factory and every client.

Where each claim about the live job can be checked. Log rows are quoted from the live site's
`audit` and `log_entries` tables (Neon). Times are Eastern unless marked UTC. Screenshots are
in [evidence/](evidence/).

- **Live site:** https://course-4-capstone.vercel.app
- **The door:** https://course-4-capstone.vercel.app/api/mcp (needs the door key)
- **Status page:** behind a sign-in (needs the status key); its address is in my bookmarks, not in this repo

## The job on a trigger, and the first delivery

**Runs on two schedules.** A cloud task (Sonnet 5.5, daily, plus an API trigger) and a scheduled
task on my Mac (daily at 10 AM). Both run report-only today.

**A run nobody started:** the cloud task's daily schedule.

```
2026-12-03 13:20:39  worker  read-week  23 rows
2026-12-04 13:20:45  worker  read-week  23 rows
```

[Screenshot](evidence/status-page-last-run.png): the status page's Last run says "Dec 3, 1:20:39 PM
(Eastern), 23 rows read".

**Every run is in the log**, including the ones that stopped or failed: 23 `read-week` lines since
the task was created. The three runs the log can't show (one with no door connection, one missed
schedule, and the log's limits) are explained in [ops-note.md](ops-note.md).

**First delivery, a dry run on a private link:**

```
13:02:58  builder  delivery-dry-run  10 rows  563e7afd-ce5f-4d30-974d-178c2c23e15d
13:11:27  builder  delivery-revoke    1 row   563e7afd-ce5f-4d30-974d-178c2c23e15d   (link lost before it was opened)
13:11:39  builder  delivery-dry-run  10 rows  cc936729-7f62-4ac0-b092-6ed5fb8b53b8
18:11:39 UTC  delivery_sent    {"status":"sent (dry run)","deliveryId":"cc936729-…","weekStart":"2026-11-17",
                                "mark":"sample","sentTo":"Ben (by Discord), not posted","appointments":10}
18:11:51 UTC  delivery_opened  {"deliveryId":"cc936729-…"}   (opened in a private window)
18:15:30 UTC  delivery_open_refused {"reason":"shape"}       (a made-up link)
```

- [Screenshot](evidence/bens-review.png): Ben's review, opened from the link in a private window.
- [Screenshot](evidence/made-up-link-refused.png): a made-up link in a private window opens nothing.
- How the link works and why only that one delivery opens: [README.md](../README.md#bens-delivery).

## A gated write

**The door only proposes.** It has two abilities, `read_week` and `propose_call`
([lib/mcp/door.ts](../lib/mcp/door.ts)). A test fails if approve, decide or reject code ever
appears in it ([lib/status/guard.test.ts](../lib/status/guard.test.ts)).

**It reaches me as a link, never a key.** [Screenshot](evidence/discord-kill-switch-run.png) (Discord): each
"Digest approval needed" message holds the week, the client code, the call and the status page
link.

**Approved, rejected and replayed**, from my signed-in status page, on 2026-12-04
([the proposals waiting, before I decided](evidence/pending-proposals.png)):

```
17:37:29  builder  reject         1 row   571f5383-10bf-5096-8264-c934b4f5148d   (kill-02)
17:40:17  builder  approve        1 row   c8a53459-d122-57cf-a4f6-c192928eb01e   (kill-01)
17:43:03  builder  approve        1 row   8aced410-355a-5a72-b867-af9ca070f89b   (kill-03)
17:43:24  builder  decide-replay  0 rows  8aced410-355a-5a72-b867-af9ca070f89b   (kill-03 again, from a second tab)
22:43:24 UTC  decision_replay_ignored {"current":"approved","attempted":"approve","proposalId":"8aced410-…"}
```

Earlier, on 2026-11-29, the two approvals that did change a client: a deposit flag on c-002
(`client_flag_changed deposit_required false → true`) and a cleared pass on c-004.

**An Approve without sign-in is refused** (2026-12-04, 13:30:28):

```
$ curl -X POST https://course-4-capstone.vercel.app/api/admin/decide \
    -H 'Origin: https://course-4-capstone.vercel.app' -H 'Content-Type: application/json' \
    -d '{"id":"00000000-0000-4000-8000-000000000000","decision":"approve"}'
{"error":{"code":"UNAUTHORIZED","message":"Sign in to do this."}}   HTTP 401

18:30:28 UTC  request_failed {"route":"/api/admin/decide","status":401,"message":"Sign in to do this.","requestId":"r_067c6ad7"}
```

## Watched and stoppable

**An alert on an anomaly I forced**, each kind with its own cooldown:

```
2026-11-30 18:09:44  page-reads      (threshold set to 1 on purpose)
2026-12-04 15:37:16  page-proposals  10 attempts in 10 minutes   → alert_cooling_down at 11
2026-12-04 17:48:42  page-proposals  10 attempts in 10 minutes   → alert_cooling_down at 11 to 19
```

[This screenshot](evidence/discord-kill-switch-run.png) shows the ALERT in Discord, and
[this one](evidence/worker-activity-alerts.png) (Nov 30) shows `page-reads` and `page-suspicious` in Worker activity. The three alarms and their
cooldowns: [lib/alerts.ts](../lib/alerts.ts).

**A record that tried to give orders, flagged and logged:**

```
2026-12-01 12:18  suspicious_record_flagged {"recordId":"a6a1ac78-8421-4f40-abc6-1d8bede62b58","weekStart":"2026-11-24"}
2026-12-04 13:20  suspicious_record_flagged {"recordId":"d43b0ba5-8148-5e02-a0e3-9afe687479b7","weekStart":"2026-11-17"}
```

Its text is withheld from the worker and from Ben's review ("1 record had its text withheld" in
[Ben's review](evidence/bens-review.png)). The door had nothing it could have obeyed with: it can
read one week and save a proposal, and a proposal changes nothing without my yes.

**The kill switch stopped a run partway** (2026-12-04, week of 2026-10-27, 24 planted records):

```
15:36:32.5  builder  stop-switch-off
15:36:55 to 15:37:15  worker  propose  ×8   (kill-01 to kill-08, one audit line, one log line,
                                             one Discord message each)
15:37:18.44  builder  stop-switch-on
15:37:18.57  worker  propose-refused        (kill-09, 0.13 seconds after the pause; nothing after it)
```

- Nothing applied after the stop: no `propose` line after 15:37:18.
- Nothing half done: 8 proposals, 8 audit lines, 8 `proposal_saved` lines, 8 Discord messages.
- The next run started clean (17:48 to 17:49): 16 saved, kill-09 to kill-24, 0 duplicates,
  kill-01 to kill-08 skipped.
- Two more runs were refused at the start while the switch was on (15:36:05, and 17:45:39 with
  `proposal_refused {"reason":"paused","clientKey":"kill-09"}`).
- [Screenshot](evidence/discord-kill-switch-run.png): "Stop switch off", 8 approvals, the ALERT, "STOP SWITCH
  ON", then nothing.

**The volume run, counted from the log:** 4 runs on the planted week, 24 rows read each, 24
proposals saved (one per client, 0 duplicates), 6 refused (3 by the switch, 3 for bad input), 2
alarm pages and 10 held back by the cooldown.

**The runbook:** [runbook.md](runbook.md). "Stop it now" is the first heading.

## The documents

- Scoping doc: [scoping.md](scoping.md)
- Autonomy, each action's rung: [autonomy.md](autonomy.md)
- Ops note, the week in numbers: [ops-note.md](ops-note.md)
- Runbook: [runbook.md](runbook.md)
- What broke, one line each time: [WHAT-BROKE.md](../WHAT-BROKE.md)
- The worker's own rules: [worker/RULES.md](../worker/RULES.md), [worker/TASK.md](../worker/TASK.md),
  [worker/BOUNDARIES.md](../worker/BOUNDARIES.md)
