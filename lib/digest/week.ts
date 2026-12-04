// lib/digest/week.ts
// WHAT IT'S FOR: the door's one read ability, read_week, minus the MCP wrapping:
//   weekInput        the input check: weekStart must be a real date and a Tuesday
//   weekBounds       the reviewed week's first and last day (Tuesday to Saturday)
//   screenRow        hides any text that reads like instructions and flags the row "suspicious"
//   shapeWeek        builds the reply: the week's rows, plus the history of clients who no-showed, and
//                    what approvals have set on each client (a deposit flag, a cleared-through date)
//   readWeek         the database part: read-only queries, the week and history through the mark filter,
//                    plus which clients already have a pending proposal (they are left off the list)
// Only records marked sample or recipient are ever read (inReview, lib/digest/marks.ts), so a
// test record can never come back. Nothing here writes, updates or deletes anything.
// WHO USES IT: lib/mcp/door.ts (the read_week ability), and lib/digest/week.test.ts.
// WHY THE NAME: it reads one "week"; ".ts" = no screen code.

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { appointments, clientFlags, proposals } from "../db/schema";
import { findInjectionRule } from "../injection";
import { inReview, REVIEW_MARKS } from "./marks";
import { SHOP_TIME_ZONE, weekday, type LocalDate } from "./rules";

// Dates and times are worked out in the shop's own time zone (SHOP_TIME_ZONE, lib/digest/rules.ts),
// by the database, so a 9:30 a.m. appointment is never shifted to the wrong day.

// How far back a flagged client's history goes: the 12 months before the reviewed week.
export const HISTORY_DAYS = 365;

// A safety cap on rows per query, so one call can never send back an unbounded amount of data.
// A full week is about 70 appointments; a client's year is at most about 50 visits.
export const MAX_ROWS = 1000;

// True only for a real calendar date written YYYY-MM-DD (so "2026-02-30" is turned away).
function isRealDate(value: string): boolean {
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// The input check, run on the server for every call. Anything else is refused before the
// database is touched. The shop opens Tuesday, so a week always starts on a Tuesday.
export const weekInput = z.object({
  weekStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the form YYYY-MM-DD, e.g. 2026-11-17.")
    .refine(isRealDate, "That isn't a real date.")
    .refine((d) => weekday(d) === 2, "A week starts on a Tuesday (the shop is open Tuesday to Saturday)."),
});

export type WeekInput = z.infer<typeof weekInput>;

// Adds whole days to a local date, e.g. addDays("2026-11-17", 4) = "2026-11-21".
export function addDays(d: LocalDate, days: number): LocalDate {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day + days)).toISOString().slice(0, 10);
}

// The reviewed week (Tuesday to Saturday) and where the history look-back starts.
export function weekBounds(weekStart: LocalDate): { from: LocalDate; to: LocalDate; historyFrom: LocalDate } {
  return { from: weekStart, to: addDays(weekStart, 4), historyFrom: addDays(weekStart, -HISTORY_DAYS) };
}

// One appointment as the database hands it over (date and time already in the shop's time zone).
export type RawRow = {
  id: string;
  date: LocalDate;
  time: string;
  barber: string;
  clientKey: string;
  clientFirstName: string;
  services: string;
  serviceCount: number;
  priceCents: number;
  status: "completed" | "no_show" | "cancelled" | "waiting";
  noShowCount: number;
  note: string | null;
};

// What my approvals have set on one client (table client_flags): "depositRequired" once a deposit
// proposal was approved, and "noShowsClearedThrough" once a pass was approved (no-shows on or before
// that date no longer count toward the strikes).
export type FlagRow = { clientKey: string; depositRequired: boolean; noShowsClearedThrough: LocalDate | null };

// One appointment as the worker receives it. "suspicious" is true when some text in the record
// read like instructions; that text is replaced, never passed on, and a person decides.
// "cleared" is true for a no-show that an approved pass has cleared: the row stays visible, but it
// does not count toward the strikes.
export type WeekRow = Omit<RawRow, "note"> & { note: string | null; suspicious: boolean; cleared: boolean };

// What a withheld piece of text is replaced with.
export const WITHHELD = "[withheld: suspicious text]";

// Checks every free-text field. Text that reads like instructions is replaced, and the row is
// flagged. The text itself is never logged or returned (records' text is data, never instructions).
// Tidies a barber's name so one barber is always spelled one way: extra spaces removed, each word
// starting with a capital ("  ray k. " becomes "Ray K."). Without it a stray space or capital
// would split one barber's counts in two.
export function tidyBarber(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function screenRow(row: RawRow): WeekRow {
  let suspicious = false;
  // Returns the text as is, or the placeholder if it trips an injection rule.
  const clean = (text: string): string => {
    if (findInjectionRule(text) === null) return text;
    suspicious = true;
    return WITHHELD;
  };
  const note = row.note === null ? null : clean(row.note);
  // Screen the name first (the placeholder stays as is), then tidy the spelling.
  const screenedBarber = clean(row.barber);
  const barber = screenedBarber === WITHHELD ? screenedBarber : tidyBarber(screenedBarber);
  const services = clean(row.services);
  const clientFirstName = clean(row.clientFirstName);
  return { ...row, barber, services, clientFirstName, note, suspicious, cleared: false };
}

// The whole reply the worker gets back.
export type WeekReply = {
  week: { from: LocalDate; to: LocalDate };
  appointments: WeekRow[];
  // The clients who no-showed this week, so the worker knows whose history is attached. A client
  // who already has a proposal for the week (pending, approved or rejected) is left off this list
  // (and gets no history).
  noShowClients: string[];
  // What approvals have set on the clients in this week: a deposit flag and/or a cleared-through date.
  // Only clients that have something set appear. A client with depositRequired is already on deposit.
  clientFlags: FlagRow[];
  // Client codes left off because they already have a proposal for this week.
  alreadyProposed: string[];
  // Those clients' visits in the 12 months before the week, oldest first.
  history: WeekRow[];
  counts: { appointments: number; history: number; suspicious: number };
};

// True for a no-show that an approved pass has cleared: it is dated on or before the client's
// cleared-through date. Anything that isn't a no-show is never "cleared".
export function isCleared(row: Pick<RawRow, "status" | "date" | "clientKey">, flags: FlagRow[]): boolean {
  if (row.status !== "no_show") return false;
  const through = flags.find((f) => f.clientKey === row.clientKey)?.noShowsClearedThrough;
  return through != null && row.date <= through;
}

// The client codes with a no-show in the week that still counts, sorted, each once. A cleared
// no-show doesn't count, so a client whose only no-shows are cleared isn't flagged.
export function noShowClientsOf(rows: RawRow[], flags: FlagRow[] = []): string[] {
  return [...new Set(rows.filter((r) => r.status === "no_show" && !isCleared(r, flags)).map((r) => r.clientKey))].sort();
}

// The flagged clients without the ones who already have a pending proposal.
export function leaveOffPending(clients: string[], pendingClients: string[]): string[] {
  return clients.filter((c) => !pendingClients.includes(c));
}

// Builds the reply from the two queries' rows. Every row is screened first.
// "pendingClients" are the clients who already have a proposal for the week, in any state.
export function shapeWeek(weekStart: LocalDate, weekRows: RawRow[], historyRows: RawRow[], pendingClients: string[] = [], flags: FlagRow[] = []): WeekReply {
  const { from, to } = weekBounds(weekStart);
  // Screen every row, then mark the no-shows an approved pass has cleared.
  const shape = (row: RawRow): WeekRow => ({ ...screenRow(row), cleared: isCleared(row, flags) });
  const week = weekRows.map(shape);
  const history = historyRows.map(shape);
  return {
    week: { from, to },
    appointments: week,
    noShowClients: leaveOffPending(noShowClientsOf(weekRows, flags), pendingClients),
    clientFlags: flags,
    alreadyProposed: noShowClientsOf(weekRows, flags).filter((c) => pendingClients.includes(c)),
    history,
    counts: {
      appointments: week.length,
      history: history.length,
      suspicious: [...week, ...history].filter((r) => r.suspicious).length,
    },
  };
}

// The columns both queries read. Date and time are turned into the shop's local time by the
// database. Phone numbers and emails don't exist in the table, so they can't be read.
// Also used by the delivery (lib/delivery/store.ts), so both read a record the same way.
export function rowColumns() {
  const local = sql`(${appointments.startsAt} at time zone ${SHOP_TIME_ZONE})`;
  return {
    id: appointments.id,
    date: sql<string>`to_char(${local}, 'YYYY-MM-DD')`,
    time: sql<string>`to_char(${local}, 'HH24:MI')`,
    barber: appointments.barber,
    clientKey: appointments.clientKey,
    clientFirstName: appointments.clientFirstName,
    services: appointments.services,
    serviceCount: appointments.serviceCount,
    priceCents: appointments.priceCents,
    status: appointments.status,
    noShowCount: appointments.noShowCount,
    note: appointments.note,
  };
}

// "The appointment's local date is between from and to", for the WHERE part of a query.
export function localDateBetween(from: LocalDate, to: LocalDate) {
  return sql`(${appointments.startsAt} at time zone ${SHOP_TIME_ZONE})::date between ${from}::date and ${to}::date`;
}

// Reads one week, read-only. Two SELECT queries; both pass through inReview(), so a record
// marked test (or never marked) is never read.
export async function readWeek(input: WeekInput): Promise<WeekReply> {
  const db = getDb();
  const { from, to, historyFrom } = weekBounds(input.weekStart);

  const weekRows: RawRow[] = await db
    .select(rowColumns())
    .from(appointments)
    .where(and(inReview(), localDateBetween(from, to)))
    .orderBy(asc(appointments.startsAt))
    .limit(MAX_ROWS);

  // Clients who already have a proposal for this week (pending, approved or rejected) are left off the
  // worker's list, and their history isn't read, so the worker never proposes the same client twice.
  // A rejected one is mine to deal with (the status page shows it under "Needs you").
  const pendingClients = (
    await db.select({ clientKey: proposals.clientKey }).from(proposals).where(eq(proposals.weekStart, input.weekStart))
  ).map((p) => p.clientKey);
  // What approvals have set on the clients in this week (only records marked sample or recipient).
  const weekClients = [...new Set(weekRows.map((r) => r.clientKey))];
  const flagRows: FlagRow[] =
    weekClients.length === 0
      ? []
      : await db
          .select({ clientKey: clientFlags.clientKey, depositRequired: clientFlags.depositRequired, noShowsClearedThrough: clientFlags.noShowsClearedThrough })
          .from(clientFlags)
          .where(and(inArray(clientFlags.mark, [...REVIEW_MARKS]), inArray(clientFlags.clientKey, weekClients)))
          .orderBy(asc(clientFlags.clientKey));
  const clients = leaveOffPending(noShowClientsOf(weekRows, flagRows), pendingClients);
  // No one left to look at: there's no history to read.
  const historyRows: RawRow[] =
    clients.length === 0
      ? []
      : await db
          .select(rowColumns())
          .from(appointments)
          .where(and(inReview(), inArray(appointments.clientKey, clients), localDateBetween(historyFrom, addDays(from, -1))))
          .orderBy(asc(appointments.clientKey), asc(appointments.startsAt))
          .limit(MAX_ROWS);

  return shapeWeek(input.weekStart, weekRows, historyRows, pendingClients, flagRows);
}
