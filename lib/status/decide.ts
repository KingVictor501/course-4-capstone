// lib/status/decide.ts
// WHAT IT'S FOR: the rules and the one database write behind the Pending section's Approve and
// Reject buttons:
//   decideInput    what the buttons may send: a proposal ID and "approve" or "reject", nothing else
//   sameOrigin     true only when the request came from this site's own page (a second lock after
//                  the sign-in, so another website can't make a signed-in browser press the button)
//   planApply      what an approved proposal changes on the client (nothing for the hand-off calls)
//   decideProposal marks ONE still-pending proposal as approved or turned down, once, and for an
//                  approved "deposit" or "pass" applies it to the client's flags in the SAME
//                  database statement, so the decision and the change happen together or not at all
// Reject changes nothing on the client. No appointment is ever touched.
// WHO USES IT: app/api/admin/decide/route.ts, and lib/status/decide.test.ts.
// WHY THE NAME: the builder "decides" a proposal; ".ts" = no screen code.

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSql } from "../db/client";
import { addDays } from "../digest/week";
import { proposals } from "../db/schema";

// The buttons send exactly these two fields. Anything extra is refused.
export const decideInput = z.object({ id: z.uuid(), decision: z.enum(["approve", "reject"]) }).strict();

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

export type DecideResult =
  | { ok: false }
  | { ok: true; status: "approved" | "turned_down"; clientKey: string; call: string; change: AppliedChange | null };

// Decides ONE proposal. Every path only matches a proposal that is still "proposed", so a decided
// one can never be flipped and two clicks at once can't both win. Returns { ok: false } when there
// was nothing to decide (already decided, no such proposal, or the client has no readable records).
//   Reject             marks it turned_down and changes nothing else.
//   Approve (hand-off) marks it approved and changes nothing else.
//   Approve (deposit or pass) marks it approved AND sets the client's flag, in one statement.
export async function decideProposal(input: DecideInput): Promise<DecideResult> {
  const db = getDb();
  const [found] = await db
    .select({ clientKey: proposals.clientKey, call: proposals.call, weekStart: proposals.weekStart })
    .from(proposals)
    .where(and(eq(proposals.id, input.id), eq(proposals.status, "proposed")));
  if (!found) return { ok: false };

  const plan = input.decision === "approve" ? planApply(found.call, found.weekStart) : null;

  // No change on the client: just record the decision.
  if (!plan) {
    const status = input.decision === "approve" ? "approved" : "turned_down";
    const rows = await db
      .update(proposals)
      .set({ status, decidedBy: "builder", decidedAt: new Date() })
      .where(and(eq(proposals.id, input.id), eq(proposals.status, "proposed")))
      .returning({ id: proposals.id });
    return rows.length === 1 ? { ok: true, status, clientKey: found.clientKey, call: found.call, change: null } : { ok: false };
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
  if (!result || result.decided !== 1 || result.applied !== 1) return { ok: false };
  // No row before means the flag had its starting value: false for a deposit, "none" for a date.
  const before = result.before ?? (plan.field === "deposit_required" ? "false" : "none");
  return { ok: true, status: "approved", clientKey: found.clientKey, call: found.call, change: { field: plan.field, before, after: plan.after } };
}
