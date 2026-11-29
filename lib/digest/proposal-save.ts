// lib/digest/proposal-save.ts
// WHAT IT'S FOR: the database part of propose_call. It saves ONE row in the proposals table, with
// status "proposed", and changes nothing else: no deposit flag, no no-show count, no appointment.
//   insertProposal the one insert: add the row, or do nothing if that exact proposal already exists
//   isOnDeposit    is this client already marked "deposit required"?
//   saveProposal   checks the stop switch, checks the client really has a readable no-show that
//                  week, then inserts the row (or reports why it couldn't)
// WHO USES IT: lib/mcp/door.ts (propose_call).
// WHY THE NAME: it saves a proposal; ".ts" = no screen code.

import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client";
import { appointments, clientFlags, proposals, settings } from "../db/schema";
import { inReview, REVIEW_MARKS } from "./marks";
import { proposalId, type ProposalInput } from "./proposal";
import { addDays, localDateBetween } from "./week";

// Saved, or the reason it wasn't. None of these reasons repeats anything the caller sent.
//   duplicate         this exact proposal (same week, client and call) already exists: nothing was added
//   already_proposed  the client already has a DIFFERENT proposal for that week: nothing was changed
export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "paused" | "no_no_show" | "already_proposed" | "already_on_deposit" }
  | { ok: false; reason: "duplicate"; id: string };

// True when an approval has already marked this client "deposit required" (a record marked sample or
// recipient). Proposing a deposit for them again would change nothing, so it is refused.
export async function isOnDeposit(clientKey: string): Promise<boolean> {
  const rows = await getDb()
    .select({ clientKey: clientFlags.clientKey })
    .from(clientFlags)
    .where(and(eq(clientFlags.clientKey, clientKey), eq(clientFlags.depositRequired, true), inArray(clientFlags.mark, [...REVIEW_MARKS])))
    .limit(1);
  return rows.length === 1;
}

// The one insert. The ID is worked out from the week, client and call (proposalId), and the insert
// says "do nothing if that ID, or that client and week, already has a row". The database decides,
// in one step, so two identical proposals arriving at the same moment can never both be added:
// exactly one gets { id } back, the other gets null.
export async function insertProposal(input: ProposalInput): Promise<{ id: string } | null> {
  const inserted = await getDb()
    .insert(proposals)
    .values({ id: proposalId(input), weekStart: input.weekStart, clientKey: input.clientKey, call: input.call, reason: input.reason, status: "proposed" })
    .onConflictDoNothing()
    .returning({ id: proposals.id });
  return inserted[0] ?? null;
}

// Saves one proposal. Three checks first, in this order:
//   1. The stop switch (settings.paused) must be off.
//   2. The client must have a no-show that week in a record marked sample or recipient (the same
//      filter as read_week), so a test client or a made-up code can never get a proposal.
//   3. A "deposit" proposal for a client who is already on deposit is refused.
//   4. The insert itself: a repeat of the same proposal is a "duplicate" (nothing added); a
//      different call for a client who already has one that week is "already_proposed".
export async function saveProposal(input: ProposalInput): Promise<SaveResult> {
  const db = getDb();

  const [switchRow] = await db.select({ paused: settings.paused }).from(settings).where(eq(settings.id, 1));
  if (!switchRow || switchRow.paused) return { ok: false, reason: "paused" };

  const found = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        inReview(),
        eq(appointments.clientKey, input.clientKey),
        eq(appointments.status, "no_show"),
        localDateBetween(input.weekStart, addDays(input.weekStart, 4)),
      ),
    )
    .limit(1);
  if (found.length === 0) return { ok: false, reason: "no_no_show" };

  // A client who is already on deposit can't be proposed for a deposit again.
  if (input.call === "deposit" && (await isOnDeposit(input.clientKey))) return { ok: false, reason: "already_on_deposit" };

  const row = await insertProposal(input);
  if (row) return { ok: true, id: row.id };

  // Nothing was added: either this exact proposal is already there, or the client has another one that week.
  const id = proposalId(input);
  const [existing] = await db.select({ id: proposals.id }).from(proposals).where(and(eq(proposals.weekStart, input.weekStart), eq(proposals.clientKey, input.clientKey)));
  return existing?.id === id ? { ok: false, reason: "duplicate", id } : { ok: false, reason: "already_proposed" };
}
