// lib/status/decide.ts
// WHAT IT'S FOR: the rules and the one database write behind the Pending section's Approve and
// Reject buttons:
//   decideInput    what the buttons may send: a proposal ID and "approve", "reject" or "handled", nothing else
//   sameOrigin     true only when the request came from this site's own page (a second lock after
//                  the sign-in, so another website can't make a signed-in browser press the button)
//   planApply      what an approved proposal changes on the client (nothing for the hand-off calls)
//   decideProposal marks ONE still-pending proposal as approved or turned down, once, and for an
//                  approved "deposit" or "pass" applies it to the client's flags in the SAME
//                  database statement, so the decision and the change happen together or not at all.
//                  A decision on a proposal that is no longer pending is a "replay": nothing changes.
//   markHandled    marks a turned-down proposal "handled" (I dealt with that client myself)
//   confirmationMessage  the Discord text sent only when a decision is new
// Reject changes nothing on the client. No appointment is ever touched.
// WHO USES IT: app/api/admin/decide/route.ts, and lib/status/decide.test.ts.
// WHY THE NAME: the builder "decides" a proposal; ".ts" = no screen code.

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSql } from "../db/client";
import { addDays } from "../digest/week";
import { proposals } from "../db/schema";

// The buttons send exactly these two fields. Anything extra is refused.
export const decideInput = z.object({ id: z.uuid(), decision: z.enum(["approve", "reject", "handled"]) }).strict();

export type DecideInput = z.infer<typeof decideInput>;

// True when the browser says the request came from this same site. A browser always adds an
// "Origin" header to a POST; one that is missing or points elsewhere is refused.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

// What an approved proposal changes on the client, or null when it changes nothing:
//   deposit  -> the client's deposit flag becomes true
//   pass     -> the client's no-shows are cleared through the reviewed week's last day (Saturday)
//   the three hand-off calls (close_call, suspicious, mismatch) -> nothing: approving only records
//   that I've looked at it and decided
export type ApplyPlan = { field: "deposit_required" | "no_shows_cleared_through"; after: string };

export function planApply(call: string, weekStart: string): ApplyPlan | null {
  if (call === "deposit") return { field: "deposit_required", after: "true" };
  if (call === "pass") return { field: "no_shows_cleared_through", after: addDays(weekStart, 4) };
  return null;
}

// A change that was applied: which field, and its value before and after. These are flag values
// (true/false, a date, or "none"), never a name, price or note, so they are safe to log.
export type AppliedChange = { field: ApplyPlan["field"]; before: string; after: string };

// What happened, in the four ways it can end:
//   decided   a new decision was recorded (and, for an approved deposit or pass, applied)
//   handled   a turned-down proposal was marked handled
//   replay    the proposal was no longer pending (already approved, rejected or handled): nothing changed
//   refused   no such proposal, or the client has no readable records so it can't be applied
export type DecideResult =
  | { kind: "decided"; status: "approved" | "turned_down"; clientKey: string; call: string; weekStart: string; change: AppliedChange | null }
  | { kind: "handled"; clientKey: string; call: string; weekStart: string }
  | { kind: "replay"; status: string }
  | { kind: "refused" };

// After an update matched nothing, works out why: the proposal is not there at all (refused), or
// it is no longer in the state this decision needs (a replay), or it is still pending but can't be
// applied (refused).
async function whyNothingHappened(id: string): Promise<DecideResult> {
  const [now] = await getDb().select({ status: proposals.status }).from(proposals).where(eq(proposals.id, id));
  if (!now) return { kind: "refused" };
  return now.status === "proposed" ? { kind: "refused" } : { kind: "replay", status: now.status };
}

// Decides ONE proposal. The check "is it still pending?" and the change happen in the SAME database
// statement (UPDATE ... WHERE status = 'proposed'). The database locks the row while it works, so
// when two decisions arrive at the same moment, the second waits, then finds the proposal no longer
// pending and matches nothing: it applies once, never twice.
//   Reject             marks it turned_down and changes nothing else.
//   Approve (hand-off) marks it approved and changes nothing else.
//   Approve (deposit or pass) marks it approved AND sets the client's flag, in one statement.
//   A proposal that is already decided is a replay: nothing changes.
export async function decideProposal(input: DecideInput): Promise<DecideResult> {
  if (input.decision === "handled") return markHandled(input.id);
  const db = getDb();
  const [found] = await db
    .select({ clientKey: proposals.clientKey, call: proposals.call, weekStart: proposals.weekStart, status: proposals.status })
    .from(proposals)
    .where(eq(proposals.id, input.id));
  if (!found) return { kind: "refused" };
  // A quick look first: if it is plainly already decided there is nothing to lock. (The statements
  // below still check again, because another click could land between this look and them.)
  if (found.status !== "proposed") return { kind: "replay", status: found.status };

  const plan = input.decision === "approve" ? planApply(found.call, found.weekStart) : null;

  // No change on the client: just record the decision.
  if (!plan) {
    const status = input.decision === "approve" ? "approved" : "turned_down";
    const rows = await db
      .update(proposals)
      .set({ status, decidedBy: "builder", decidedAt: new Date() })
      .where(and(eq(proposals.id, input.id), eq(proposals.status, "proposed")))
      .returning({ id: proposals.id });
    if (rows.length !== 1) return whyNothingHappened(input.id);
    return { kind: "decided", status, clientKey: found.clientKey, call: found.call, weekStart: found.weekStart, change: null };
  }

  // THE APPLY. One statement with three steps that stand or fall together:
  //   decided  marks the proposal approved (only if it is still "proposed" and the client has
  //            readable records, so a test or made-up client can never be flagged)
  //   old      reads the client's flag as it is BEFORE this statement changes anything
  //   applied  sets the client's flag from the proposal (creating the row if the client has none),
  //            copying the client's mark from their own appointments
  // The reply says how many rows each step touched, and the flag's old value.
  const sql = getSql();
  const rows = (plan.field === "deposit_required"
    ? await sql`
        with decided as (
          update proposals set status = 'approved', decided_by = 'builder', decided_at = now()
          where id = ${input.id}::uuid and status = 'proposed'
            and exists (select 1 from appointments a where a.client_key = proposals.client_key and a.mark in ('sample', 'recipient'))
          returning id, client_key
        ), old as (
          select deposit_required::text as v from client_flags where client_key in (select client_key from decided)
        ), applied as (
          insert into client_flags (client_key, mark, deposit_required, last_proposal_id)
          select d.client_key,
                 (select a.mark from appointments a where a.client_key = d.client_key and a.mark in ('sample', 'recipient') limit 1),
                 true, d.id
          from decided d
          on conflict (client_key) do update
            set deposit_required = true, last_proposal_id = excluded.last_proposal_id, updated_at = now()
          returning client_key
        )
        select (select count(*)::int from decided) as decided, (select count(*)::int from applied) as applied, (select v from old) as before`
    : await sql`
        with decided as (
          update proposals set status = 'approved', decided_by = 'builder', decided_at = now()
          where id = ${input.id}::uuid and status = 'proposed'
            and exists (select 1 from appointments a where a.client_key = proposals.client_key and a.mark in ('sample', 'recipient'))
          returning id, client_key
        ), old as (
          select no_shows_cleared_through::text as v from client_flags where client_key in (select client_key from decided)
        ), applied as (
          insert into client_flags (client_key, mark, no_shows_cleared_through, last_proposal_id)
          select d.client_key,
                 (select a.mark from appointments a where a.client_key = d.client_key and a.mark in ('sample', 'recipient') limit 1),
                 ${plan.after}::date, d.id
          from decided d
          on conflict (client_key) do update
            set no_shows_cleared_through = greatest(client_flags.no_shows_cleared_through, excluded.no_shows_cleared_through),
                last_proposal_id = excluded.last_proposal_id, updated_at = now()
          returning client_key
        )
        select (select count(*)::int from decided) as decided, (select count(*)::int from applied) as applied, (select v from old) as before`) as {
    decided: number;
    applied: number;
    before: string | null;
  }[];
  const result = rows[0];
  if (!result || result.decided !== 1 || result.applied !== 1) return whyNothingHappened(input.id);
  // No row before means the flag had its starting value: false for a deposit, "none" for a date.
  const before = result.before ?? (plan.field === "deposit_required" ? "false" : "none");
  return {
    kind: "decided",
    status: "approved",
    clientKey: found.clientKey,
    call: found.call,
    weekStart: found.weekStart,
    change: { field: plan.field, before, after: plan.after },
  };
}

// Marks a turned-down proposal "handled": I dealt with that client myself, so it stops showing as
// needing me. It only matches a turned-down proposal that isn't handled yet, so a second click is a
// replay. It changes nothing about the client.
export async function markHandled(id: string): Promise<DecideResult> {
  const db = getDb();
  const rows = await db
    .update(proposals)
    .set({ handledAt: new Date() })
    .where(and(eq(proposals.id, id), eq(proposals.status, "turned_down"), isNull(proposals.handledAt)))
    .returning({ clientKey: proposals.clientKey, call: proposals.call, weekStart: proposals.weekStart });
  const row = rows[0];
  if (row) return { kind: "handled", ...row };
  // Nothing matched: it's already handled (a replay), still pending or approved (not something to
  // mark handled), or missing.
  const [now] = await db.select({ status: proposals.status, handledAt: proposals.handledAt }).from(proposals).where(eq(proposals.id, id));
  if (!now) return { kind: "refused" };
  return now.status === "turned_down" ? { kind: "replay", status: "handled" } : { kind: "refused" };
}

// The confirmation posted to Discord, only when a decision is new (never for a replay). Week,
// client code, call and the outcome: never the reason, a name or any record text.
export function confirmationMessage(result: Extract<DecideResult, { kind: "decided" }>, link: string | null): string {
  const what = `week of ${result.weekStart}, client ${result.clientKey}, call: ${result.call}`;
  const outcome =
    result.status === "turned_down"
      ? "You rejected it. Nothing changed on the client. It now shows on the status page as needing you."
      : result.change
        ? `You approved it. ${result.change.field === "deposit_required" ? "The deposit flag is now on" : `No-shows are now cleared through ${result.change.after}`} for that client.`
        : "You approved it. Nothing was applied: this call only records your answer.";
  return [`Decision recorded: ${what}.`, outcome, ...(link ? [`Status page: ${link}`] : [])].join("\n");
}
