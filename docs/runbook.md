# Runbook: the weekly Digest worker

The worker reads one week of Fade Factory's appointments through the door (`/api/mcp`) and
proposes calls on clients. Nothing it proposes changes a client until a person approves it on the
status page. It runs on two schedules: a cloud task and a task on the builder's Mac.

## Stop it now

1. Open the status page (its address is saved in my browser bookmarks, not in this repo) and sign in with the status key.
2. At the top, under **Stop switch**, press **Pause the worker**.

That's all. The door checks the switch at the start of every proposal, so the worker's very next
proposal is refused and nothing more is saved, even mid-run. Discord gets a "STOP SWITCH ON"
notice. Reading the week still works while paused; reading changes nothing.

No status key? Use either way below.

## If the button doesn't work

**Flip the same switch in the database.** In the Neon console, open the project, then
**SQL Editor**, and run:

```sql
update settings set paused = true where id = 1;
```

**Stop new runs from starting.** This doesn't stop a run already going; the switch does.

- Cloud task: at claude.ai/code, open the scheduled task **Fade Factory Worker (cloud)** and turn
  off the on/off switch at the top of its page. To shut off its API trigger too, open the menu
  next to its name, choose **Edit**, and press **Delete token**.
- Mac task: in the Claude desktop app, open the **Code** tab, then **Scheduled**, then
  **fade-factory-task-1**, and set **Status** to **Paused**.

**Last resort: lock the door.** In Vercel, delete or change the `MCP_API_KEY` environment variable
and redeploy. Every door call is then refused, reads included.

## Check it's stopped

- The status page's Stop switch section says the worker is paused.
- On the logs page, any later proposal attempt shows `proposal_refused` with reason `paused`.
- No new "Digest approval needed" messages arrive in Discord.

## The two logbooks

**The app's log: what really happened.** Counted from here, never from the worker's own words.

- The logs page (signed in): every event, newest first, filterable by event, level, route and
  time. Proposals show as `proposal_saved` and `proposal_refused`; decisions as
  `proposal_decided` and `decision_replay_ignored`; alarms as `alert_sent`; the switch as
  `stop_switch_changed`.
- The status page's **Worker activity** section: the audit trail, one line per action (who, what,
  how many rows, when).
- Both live in the Neon database (tables `log_entries` and `audit`). Log lines are kept 90 days.

**The worker's log: what the worker says it did.**

- Cloud task: open it at claude.ai/code and look under **History**. Click a run to read the
  worker's report.
- Mac task: **Code** tab, **Scheduled**, **fade-factory-task-1**, then **History** (hover a skipped
  run to see why it was skipped, e.g. the Mac was asleep).

If the two disagree, the app's log wins.

## Start it again

1. Find out why it was stopped, in the app's log, before anything else.
2. On the status page, press **Resume the worker**, then **Yes, resume**.
3. Turn any paused schedule back on.

A run that resumes skips every client who already has a proposal that week, so nothing is
proposed twice.

## Who to tell

The builder holds the status key, the Neon and Vercel accounts, and the Claude account that owns
both schedules. Alerts and approval requests go to the builder's Discord server, never to Ben.
