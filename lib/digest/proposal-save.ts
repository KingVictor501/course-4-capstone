// lib/digest/proposal-save.ts
// WHAT IT'S FOR: the database part of propose_call. It saves ONE row in the proposals table, with
// status "proposed", and changes nothing else: no deposit flag, no no-show count, no appointment.
//   saveProposal   checks the stop switch, checks the client really has a readable no-show that
//                  week, then inserts the row (or reports why it couldn't)
// WHO USES IT: lib/mcp/door.ts (propose_call).
// WHY THE NAME: it saves a proposal; ".ts" = no screen code.

import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { appointments, proposals, settings } from "../db/schema";
import { inReview } from "./marks";
import type { ProposalInput } from "./proposal";
import { addDays, localDateBetween } from "./week";

// Saved, or the reason it wasn't. None of these reasons repeats anything the caller sent.
export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "paused" | "no_no_show" | "already_proposed" };

// Saves one proposal. Three checks first, in this order:
//   1. The stop switch (settings.paused) must be off.
//   2. The client must have a no-show that week in a record marked sample or recipient (the same
//      filter as read_week), so a test client or a made-up code can never get a proposal.
//   3. There must be no proposal yet for that client and week (the table allows only one, and a
//      decided one is never overwritten).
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

  // "Do nothing if that client and week already have a row": the unique index decides, so two
  // calls at the same moment can't both insert.
  const inserted = await db
    .insert(proposals)
    .values({ weekStart: input.weekStart, clientKey: input.clientKey, call: input.call, reason: input.reason, status: "proposed" })
    .onConflictDoNothing()
    .returning({ id: proposals.id });
  const row = inserted[0];
  return row ? { ok: true, id: row.id } : { ok: false, reason: "already_proposed" };
}
