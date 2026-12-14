// lib/audit.ts
// WHAT IT'S FOR: writes ONE line in the audit table for every touch of the door: who, what,
// when (the database stamps the time), and how many rows. The door calls it for every read and
// every refusal:
//   toAuditRow   checks a touch and builds the row. The only things a row can hold are the actor,
//                an action label, a row count and a record ID, so a name, price, note or request
//                text has nowhere to go.
//   recordTouch  writes the row, and one matching line in the general log. It never throws: if
//                the write fails, one warning goes to the log and the request carries on.
// WHO USES IT: lib/mcp/door.ts (reads) and app/api/mcp/route.ts (refusals). Tested by
// lib/audit.test.ts.
// WHY THE NAME: an "audit" is a record of who touched what; ".ts" = no screen code.
//
// PRIVACY: log lines name the work, never a record: actor, action, rows. Nothing else.

import { log } from "./logger";

// Who touched it. Matches the audit_actor list in lib/db/schema.ts.
export type AuditActor = "worker" | "builder" | "stranger" | "recipient";

// One touch. There is deliberately no field for free text.
export type Touch = {
  actor: AuditActor;
  // A short label: lowercase words joined by dashes, e.g. read-week or door-refused.
  action: string;
  // How many rows were read or written, when it was more than one.
  rows?: number;
  // The one record touched (an appointment or proposal ID), when it was exactly one.
  recordId?: string;
};

// What goes into the audit table.
export type AuditRow = { actor: AuditActor; action: string; rows: number | null; recordId: string | null };

const ACTORS: readonly AuditActor[] = ["worker", "builder", "stranger", "recipient"];
const ACTION_SHAPE = /^[a-z]+(-[a-z]+){0,3}$/;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Checks a touch and turns it into a row. Returns null for anything that doesn't fit, so a
// mistake in the code can't put free text into the audit table.
export function toAuditRow(touch: Touch): AuditRow | null {
  if (!ACTORS.includes(touch.actor)) return null;
  if (!ACTION_SHAPE.test(touch.action) || touch.action.length > 40) return null;
  if (touch.rows !== undefined && (!Number.isInteger(touch.rows) || touch.rows < 0)) return null;
  if (touch.recordId !== undefined && !UUID_SHAPE.test(touch.recordId)) return null;
  return { actor: touch.actor, action: touch.action, rows: touch.rows ?? null, recordId: touch.recordId ?? null };
}

// Writes one audit line, and one matching line in the general log (so it shows in the log
// viewer too). It waits for the write before returning, because Vercel can pause a server as
// soon as the reply is sent. It never throws.
export async function recordTouch(touch: Touch): Promise<void> {
  const row = toAuditRow(touch);
  if (!row) {
    log.warn("audit_rejected", {});
    return;
  }
  // The general log line: who, what, how many. Never a record's contents.
  log.info("audit_touch", { actor: row.actor, action: row.action, rows: row.rows });
  try {
    // Loaded only now, so tests of the rules above need no database.
    const { getDb } = await import("./db/client");
    const { audit } = await import("./db/schema");
    await getDb().insert(audit).values(row);
  } catch (error) {
    // Only the KIND of error, never its message (a failed query's message carries its values).
    log.warn("audit_write_failed", { kind: error instanceof Error ? error.name : "unknown" });
  }
}
