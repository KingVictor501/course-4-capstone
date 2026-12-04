# Autonomy: how much freedom each action of the weekly Digest gets

Everyone here is made up: Ben, Fade Factory and every client. This page lists every action the
Digest job can take, the rung of freedom I put it on, and what one rung either side would cost.
It follows `docs/scoping.md` (who it's for and the rules) and `docs/approval-sort.md`.

## The ladder

| Rung | Meaning |
|---|---|
| 0 | Never. There's no way to do it, or the rules forbid it. |
| 1 | Suggest. The worker writes it in its report and a person does it. |
| 2 | Ask first. It happens only after the builder's yes. |
| 3 | Do it, then report. It happens on its own and leaves a record I can check. |
| 4 | Do it silently. No record. |

Nothing in this job sits on rung 4. Every action leaves an audit line or a log line.

## Every action, at a glance

| Action | Who does it | Rung |
|---|---|---|
| Read one week of appointments (`read_week`) | worker | 3 |
| Count, sort and write the weekly report | worker | 3 |
| Propose a call on a client (`propose_call`) | worker | 3 by design; 1 today |
| Write a deposit flag on a client | app, after my yes | 2 |
| Clear a passed client's no-shows | app, after my yes | 2 |
| Make Ben's delivery | app, when I press the button | 2 |
| Alert me in Discord when something looks wrong | app | 3 |
| Approve or reject its own proposals | worker | 0 |
| Flip the stop switch | worker | 0 |
| Send a push notification | worker | 0, by rule only |
| Message a client, edit an appointment, touch payments, read another shop | worker | 0 |

## Each action, one rung up and one rung down

### Read one week of appointments: rung 3

The door's `read_week` only reads, only returns records marked sample or recipient, and every
call leaves a `read-week` audit line with the number of rows.

- **One rung up (4, silent):** I'd lose the audit line, which is how I know a read happened, when,
  and how many rows it saw. That's how I spotted a missing scheduled run, and how the volume of
  each run is counted.
- **One rung down (2, ask first):** a yes before every read protects nothing, because reading
  changes nothing and returns no phone numbers, emails or payment data. It would waste a click
  every week and stop the scheduled run cold while I'm away.

### Count, sort and write the weekly report: rung 3

Arithmetic on rows already read: per-barber counts, the clients at two or more no-shows, the
deep look at three or more. The report is the worker's only output.

- **One rung up (4, silent):** no report means nothing to check the worker's judgment against.
  The report is also where it admits what it was unsure about.
- **One rung down (2, ask first):** approving a draft before it's written is backwards. The draft
  changes nothing; I read it after.

### Propose a call on a client: rung 3 by design, rung 1 today

`propose_call` saves one proposal row and posts one approval request to my Discord. A proposal
changes no client. The stop switch governs it: while the switch is on, every proposal is refused.

Today both schedules run report-only: the worker writes each proposal in its report (rung 1) and
the stop switch is on. On 2026-12-04 I switched it off for a watched run and the worker proposed
on its own (rung 3): 24 proposals, one per client, no duplicates, stopped mid-run by the switch.
On my own Mac the task also asks before every `propose_call`, which is rung 2 there.

- **One rung up (4, silent):** a proposal I don't hear about is a proposal I can't answer. The
  Discord message is the whole point.
- **One rung down (2, ask first):** I'd be approving the request for approval. That's two yeses for
  one change, and the first one carries no information.
- **Why it's held at 1 for now:** rung 3 means approval requests arrive whenever the schedule
  fires. Until the job has run unattended for a few weeks without surprises, I want them only
  when I'm watching.

### Write a deposit flag: rung 2 (the riskiest action)

The client must pay a deposit at their next booking. Applied only from my signed-in status page;
the door has no way to do it, and an approve sent twice changes nothing the second time.

- **One rung up (3, do it then report):** I'd lose the human look at the one action that can hurt
  a real relationship. The worst case is a loyal regular, flagged by a count that missed the
  context (a hospital stay, a new job), who feels accused and quietly takes their business
  elsewhere. Nobody would notice until they were gone.
- **One rung down (1, suggest):** I'd edit the flag in the database by hand. That wastes the
  approval page's guard rails: the link from proposal to change in the log, the check that the
  client really no-showed that week, and the replay guard. A hand edit could hit the wrong client.

**The case for rung 3, and why rung 2 still wins.** Rung 3 has a real argument. The rule is
written down and mechanical (three no-shows, three gaps of 7 weeks or more, the holiday
exception), the worker applies it the same way every week, and a deposit flag is easy to undo.
At 65 to 70 appointments a week, Ben's shop sees maybe one or two flags a week, so the approvals
cost almost nothing to automate away, and a late approval leaves a no-show client booking free
for another week.

Rung 2 still wins, for three reasons. First, the cost is lopsided: a deposit missed for a week
costs one more possible no-show, about $55 (the shop's typical visit), while a wrongly flagged regular can cost years of
visits. Second, being easy to undo in the database doesn't make it easy to undo with the client:
once they've been asked for a deposit at the counter, the damage is done. Third, the same one or
two flags a week that make automation cheap also make my yes cheap: under a minute a week.

### Clear a passed client's no-shows: rung 2

The mirror of the deposit flag: a valuable regular's strikes are wiped.

- **One rung up (3):** a client who should pay a deposit could be wiped clean by mistake, and
  nobody notices either.
- **One rung down (1):** the same waste as the deposit flag: a hand edit with no guard rails.

### Make Ben's delivery: rung 2

I press "Make a delivery" on the status page. The app builds the review from counts and client
codes, never the worker's words, and every delivery is a dry run for now: logged as sent, with
where it would go, posted nowhere.

- **One rung up (3, automatic every week):** a wrong review, or one carrying a test record, would
  reach the owner with nobody having looked. The delivery refuses test records, but until a few
  weeks of reviews have matched my hand count, I want to see each one first.
- **One rung down (1, I write it myself):** that's the 29 minutes a week this job exists to save.

### Alert me in Discord: rung 3

The app pages me on too many proposal attempts, too many page reads, and a suspicious record,
each with its own cooldown, and logs every alert it sends or holds back.

- **One rung up (4, silent):** an alarm nobody hears is no alarm.
- **One rung down (2, ask before alerting):** an alarm that waits for permission arrives too late.

### Approve or reject its own proposals, flip the stop switch: rung 0

There's no tool for either. The door has two abilities, and a test fails if decision or switch
code ever appears in it. Rung 1 (suggest) already happens through the proposal itself.
Anything above 0 would let the worker mark its own homework or turn off its own brake.

### Send a push notification: rung 0, by rule only

The one rung-0 action held by instructions rather than by a missing tool. The cloud task gives
the worker a push-notification tool, and in one run it used it once to tell me the run had
stopped. It only reaches me, never Ben or a client. Its instructions now forbid it, and its
report says so if it ever uses it. If I can remove the tool from the task, that's the better fix.

### Message a client, edit an appointment, touch payments, read another shop: rung 0

No tool exists. No phone numbers or emails are stored, the door has no write ability on
appointments, and it reads one shop's records only.
