// lib/status/data.ts
// WHAT IT'S FOR: the database side of the status page.
//   searchLogs      log lines, newest first, filtered by level, event, route and time range
//   pendingProposals the worker's proposals still waiting for my yes or no
//   needsYou         proposals I rejected and haven't marked handled yet
//   recentAudit     the newest audit lines: who, what, when, how many rows (never contents)
//   recordsSummary  how many records carry each mark, how many the worker may read, and the
//                   planted test record(s) with only an ID, mark, date, status and client code
// Only called after the sign-in check (lib/auth/status-access.ts).
// WHO USES IT: the status page. The filter rules are in lib/status/rules.ts (tested).
// WHY THE NAME: status page data; ".ts" = no screen code.

import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lt, ne, sql, type SQL } from "drizzle-orm";
import { getDb } from "../db/client";
import { appointments, audit, clientFlags, logEntries, proposals } from "../db/schema";
import { inReview, REVIEW_MARKS } from "../digest/marks";
import { SHOP_TIME_ZONE } from "../digest/rules";
import type { AuditLine, LogFilters } from "./rules";

// One log line as the page shows it (the time as text, ready to print).
export type LogRow = { id: string; ts: string; level: string; event: string; route: string | null; requestId: string | null; details: unknown };

// Log lines matching the filters, newest first, at most "limit".
export async function searchLogs(filters: LogFilters, now: Date = new Date(), limit = 200): Promise<LogRow[]> {
  const where: SQL[] = [gte(logEntries.ts, new Date(now.getTime() - filters.rangeHours * 3600 * 1000))];
  if (filters.level) where.push(eq(logEntries.level, filters.level));
  // "%" means "anything" in a LIKE search; the typed text is passed as a value, never as SQL.
  if (filters.event) where.push(ilike(logEntries.event, `%${filters.event}%`));
  if (filters.route) where.push(ilike(logEntries.route, `%${filters.route}%`));
  if (filters.hideDebug && !filters.level) where.push(ne(logEntries.level, "debug"));
  const rows = await getDb()
    .select()
    .from(logEntries)
    .where(and(...where, lt(logEntries.ts, new Date(now.getTime() + 60_000))))
    .orderBy(desc(logEntries.ts))
    .limit(limit);
  return rows.map((r) => ({ ...r, ts: r.ts.toISOString() }));
}

// One proposal still waiting for a decision, as the Pending section shows it: IDs, the week, the
// client code, the proposed call, and the worker's one-line reason (counts and dates only).
export type PendingRow = { id: string; weekStart: string; clientKey: string; call: string; reason: string };

// The proposals still waiting for my yes or no, newest first.
export async function pendingProposals(limit = 50): Promise<PendingRow[]> {
  return getDb()
    .select({ id: proposals.id, weekStart: proposals.weekStart, clientKey: proposals.clientKey, call: proposals.call, reason: proposals.reason })
    .from(proposals)
    .where(eq(proposals.status, "proposed"))
    .orderBy(desc(proposals.createdAt))
    .limit(limit);
}

// One client's flags, as the Client flags section shows them: the code, deposit on or off, and the
// date their no-shows are cleared through (or null).
export type FlagLine = { clientKey: string; depositRequired: boolean; noShowsClearedThrough: string | null };

// Every client that has a flag set (a deposit, or a cleared-through date), by client code. Only
// records marked sample or recipient, the same ones the worker can see.
export async function clientFlagsList(): Promise<FlagLine[]> {
  return getDb()
    .select({ clientKey: clientFlags.clientKey, depositRequired: clientFlags.depositRequired, noShowsClearedThrough: clientFlags.noShowsClearedThrough })
    .from(clientFlags)
    .where(inArray(clientFlags.mark, [...REVIEW_MARKS]))
    .orderBy(asc(clientFlags.clientKey));
}

// The proposals I turned down and haven't marked handled: the worker's call was rejected, so I
// have to deal with that client myself. Newest first.
export async function needsYou(limit = 50): Promise<PendingRow[]> {
  return getDb()
    .select({ id: proposals.id, weekStart: proposals.weekStart, clientKey: proposals.clientKey, call: proposals.call, reason: proposals.reason })
    .from(proposals)
    .where(and(eq(proposals.status, "turned_down"), isNull(proposals.handledAt)))
    .orderBy(desc(proposals.decidedAt))
    .limit(limit);
}

// When the worker last read the week: the newest "read-week" audit line's time (an ISO string)
// and its row count, or null if it has never run. Only the time and a count, nothing from a record.
export async function lastRun(): Promise<{ ts: string; rows: number | null } | null> {
  const rows = await getDb()
    .select({ ts: audit.ts, rows: audit.rows })
    .from(audit)
    .where(eq(audit.action, "read-week"))
    .orderBy(desc(audit.ts))
    .limit(1);
  return rows[0] ? { ts: rows[0].ts.toISOString(), rows: rows[0].rows } : null;
}

// The newest audit lines, newest first. Only four columns are read: actor, action, rows and time.
export async function recentAudit(limit = 50): Promise<AuditLine[]> {
  const rows = await getDb()
    .select({ ts: audit.ts, actor: audit.actor, action: audit.action, rows: audit.rows })
    .from(audit)
    .orderBy(desc(audit.ts))
    .limit(limit);
  return rows.map((r) => ({ ...r, ts: r.ts.toISOString() }));
}

// A planted test record as the page shows it. No name, note or price: it's enough to see the mark.
export type TestRecordRow = { id: string; mark: string; date: string; status: string; clientKey: string };

export type RecordsSummary = {
  // How many records carry each mark, e.g. [{ mark: "sample", n: 61 }, { mark: "test", n: 1 }].
  byMark: { mark: string; n: number }[];
  total: number;
  // How many the worker's read can return: the same inReview() filter the door uses.
  readable: number;
  testRecords: TestRecordRow[];
};

// Counts records by mark and lists the test record(s). Reads counts and a few non-private columns only.
export async function recordsSummary(): Promise<RecordsSummary> {
  const db = getDb();
  const byMark = await db.select({ mark: appointments.mark, n: count() }).from(appointments).groupBy(appointments.mark).orderBy(appointments.mark);
  const [readable] = await db.select({ n: count() }).from(appointments).where(inReview());
  const testRecords = await db
    .select({
      id: appointments.id,
      mark: appointments.mark,
      date: sql<string>`to_char(${appointments.startsAt} at time zone ${SHOP_TIME_ZONE}, 'YYYY-MM-DD')`,
      status: appointments.status,
      clientKey: appointments.clientKey,
    })
    .from(appointments)
    .where(eq(appointments.mark, "test"))
    .limit(5);
  return { byMark, total: byMark.reduce((sum, m) => sum + m.n, 0), readable: readable?.n ?? 0, testRecords };
}
