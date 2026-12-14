// lib/delivery/notes.ts
// WHAT IT'S FOR: the status page's side of Ben's answers. Used only from the signed-in status page:
//   noteQueue        the "Fix this" notes I haven't marked Done, newest first (the ONLY place a note's
//                    words are ever read back out of the database)
//   markNoteDone     marks one note Done. A repeat changes nothing (and says so).
//   deliveryCounts   how many deliveries were Sent, Opened and Acted on, counted from the audit
//                    table (distinct deliveries, not lines), so a replay or a second look adds nothing
//   noteDoneInput    what the Done button may send: one note's ID, nothing else
// The worker's door never imports this file (a guard test checks), so it can't read a note.
// A note is flagged when it looks like instructions (lib/injection.ts): it is still shown, as plain
// text, because a person is the one reading it.
// WHO USES IT: app/admin/status/page.tsx and app/api/admin/note-done/route.ts.
// WHY THE NAME: the notes from Ben's answers; ".ts" = no screen code.

import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { audit, deliveries, deliveryAnswers } from "../db/schema";
import { getDb } from "../db/client";
import { findInjectionRule } from "../injection";

// What the Done button may send: one note's ID. Anything extra is refused.
export const noteDoneInput = z.object({ id: z.uuid() }).strict();

// One note in the queue, as the status page shows it. "flagged" means it looks like instructions.
export type NoteRow = { id: string; seq: number; test: boolean; createdAt: string; note: string; flagged: boolean };

// The notes still waiting for me, newest first. Only "Fix this" answers carry a note.
export async function noteQueue(limit = 50): Promise<NoteRow[]> {
  const rows = await getDb()
    .select({ id: deliveryAnswers.id, seq: deliveries.seq, test: deliveries.test, createdAt: deliveryAnswers.createdAt, note: deliveryAnswers.note })
    .from(deliveryAnswers)
    .innerJoin(deliveries, eq(deliveries.id, deliveryAnswers.deliveryId))
    .where(and(eq(deliveryAnswers.answer, "fix"), isNull(deliveryAnswers.doneAt)))
    .orderBy(desc(deliveryAnswers.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    seq: r.seq ?? 0,
    test: r.test,
    createdAt: r.createdAt.toISOString(),
    note: r.note ?? "",
    flagged: findInjectionRule(r.note ?? "") !== null,
  }));
}

// What marking a note Done did:
//   done     it was waiting and now isn't (the delivery's ID, for the audit line)
//   replay   it was already Done: nothing changed
//   missing  there is no such note
export type DoneResult = { kind: "done"; deliveryId: string; seq: number; test: boolean } | { kind: "replay" } | { kind: "missing" };

// Marks one note Done, in ONE statement that only touches a note not already Done.
export async function markNoteDone(id: string): Promise<DoneResult> {
  const db = getDb();
  const [changed] = await db
    .update(deliveryAnswers)
    .set({ doneAt: new Date() })
    .where(and(eq(deliveryAnswers.id, id), eq(deliveryAnswers.answer, "fix"), isNull(deliveryAnswers.doneAt)))
    .returning({ deliveryId: deliveryAnswers.deliveryId });
  if (changed) {
    const [d] = await db.select({ seq: deliveries.seq, test: deliveries.test }).from(deliveries).where(eq(deliveries.id, changed.deliveryId)).limit(1);
    return { kind: "done", deliveryId: changed.deliveryId, seq: d?.seq ?? 0, test: d?.test ?? false };
  }
  const [exists] = await db.select({ id: deliveryAnswers.id }).from(deliveryAnswers).where(and(eq(deliveryAnswers.id, id), eq(deliveryAnswers.answer, "fix"))).limit(1);
  return exists ? { kind: "replay" } : { kind: "missing" };
}

// The numbers on the count line. Each counts DELIVERIES (distinct), never lines.
export type DeliveryCounts = { sent: number; opened: number; acted: number; total: number; tests: number };

// Counts come from the audit table (the lasting record), not the log (which is pruned):
//   Sent    deliveries with a "delivery-dry-run" line
//   Opened  deliveries Ben opened ("delivery-opened"; previews and my own views are separate lines)
//   Acted   deliveries that got an answer ("delivery-answered")
export async function deliveryCounts(): Promise<DeliveryCounts> {
  const db = getDb();
  const rows = await db
    .select({ action: audit.action, n: sql<number>`count(distinct ${audit.recordId})::int` })
    .from(audit)
    .where(inArray(audit.action, ["delivery-dry-run", "delivery-opened", "delivery-answered"]))
    .groupBy(audit.action);
  const of = (action: string): number => rows.find((r) => r.action === action)?.n ?? 0;
  const [all] = await db.select({ total: count(), tests: sql<number>`count(*) filter (where ${deliveries.test})::int` }).from(deliveries);
  return { sent: of("delivery-dry-run"), opened: of("delivery-opened"), acted: of("delivery-answered"), total: all?.total ?? 0, tests: all?.tests ?? 0 };
}
