// lib/delivery/store.ts
// WHAT IT'S FOR: the database side of deliveries, used only from the signed-in status page:
//   deliverInput      what the Deliveries buttons may send: make one for a week (optionally marked as
//                     my own test), or revoke one
//   lastFullWeek      the Tuesday that starts the most recent week that has ended (the default week)
//   deliveryMark      the mark a new delivery carries: recipient only if every record is, otherwise sample
//   makeDelivery      reads the week (sample and recipient records only), builds the review, and
//                     saves it with the link key's fingerprint. Returns the key ONCE, never stored.
//   revokeDelivery    stops one delivery's link from opening anything, once
//   recentDeliveries  the newest deliveries for the status page: never a key or a fingerprint
//   openDelivery      Ben's page: looks up a link's key by its fingerprint and hands back that one
//                     delivery, only if it may open (marked sample or recipient, not expired, not revoked)
// It is a DRY RUN: nothing is posted anywhere. DRY_RUN_DESTINATION is where a real send would go,
// named for the log line; it is not an address and holds no webhook.
// WHO USES IT: app/api/admin/deliver/route.ts, app/admin/status/page.tsx and app/api/delivery/open/route.ts. The pure parts are
// tested by lib/delivery/store.test.ts.
// WHY THE NAME: it stores deliveries; ".ts" = no screen code.

import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { appointments, clientFlags, deliveries, proposals, settings } from "../db/schema";
import { inReview, REVIEW_MARKS, type RecordMark } from "../digest/marks";
import { SHOP_TIME_ZONE, weekday, type LocalDate } from "../digest/rules";
import { addDays, localDateBetween, MAX_ROWS, rowColumns, weekBounds, weekInput, type FlagRow } from "../digest/week";
import { buildDelivery, type DeliveryContent, type DeliveryRow, type WeekProposal } from "./build";
import { expiresAt, isOpenable, newToken, tokenHash } from "./token";

// Where a real send would go. A dry run posts nothing; this text only names the place in the log.
export const DRY_RUN_DESTINATION = "Ben (by Discord), not posted";

// The buttons send exactly one of these two shapes. Anything else is refused.
export const deliverInput = z.discriminatedUnion("action", [
  // "test" marks a delivery I made to try the page myself: its taps are mine, not Ben's.
  z.object({ action: z.literal("make"), weekStart: weekInput.shape.weekStart, test: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("revoke"), id: z.uuid() }).strict(),
]);

export type DeliverInput = z.infer<typeof deliverInput>;

// Today's date in the shop's time zone, e.g. "2026-12-04".
function shopToday(now: Date): LocalDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// The Tuesday that starts the most recent week whose Saturday is before today (shop time).
export function lastFullWeek(now: Date): LocalDate {
  const today = shopToday(now);
  // Back up to this week's Tuesday (or last week's, before Tuesday), then one more week if this
  // week's Saturday hasn't passed yet.
  let tuesday = addDays(today, -((weekday(today) - 2 + 7) % 7));
  if (addDays(tuesday, 4) >= today) tuesday = addDays(tuesday, -7);
  return tuesday;
}

// A delivery is marked recipient only when every record in it is; otherwise sample.
export function deliveryMark(rows: { mark: RecordMark }[]): "sample" | "recipient" {
  return rows.length > 0 && rows.every((r) => r.mark === "recipient") ? "recipient" : "sample";
}

// What makeDelivery hands back. "token" is the link's key: shown to me once and never stored.
export type MadeDelivery = { id: string; seq: number; test: boolean; token: string; expiresAt: Date; content: DeliveryContent; mark: "sample" | "recipient" };

// Reads the week and builds the review, read-only. Every query passes through the mark filter, so
// a test record is never read (and the build would refuse one anyway). Null when the week is empty.
async function readForDelivery(weekStart: LocalDate): Promise<{ content: DeliveryContent; mark: "sample" | "recipient" } | null> {
  const db = getDb();
  const { from, to, historyFrom } = weekBounds(weekStart);
  const columns = { ...rowColumns(), mark: appointments.mark };

  const weekRows: DeliveryRow[] = await db.select(columns).from(appointments).where(and(inReview(), localDateBetween(from, to))).orderBy(asc(appointments.startsAt)).limit(MAX_ROWS);
  if (weekRows.length === 0) return null;

  // Every client who no-showed this week, including those who already have a proposal: Ben's
  // review leaves no flagged client out.
  const noShowClients = [...new Set(weekRows.filter((r) => r.status === "no_show").map((r) => r.clientKey))];
  const historyRows: DeliveryRow[] =
    noShowClients.length === 0
      ? []
      : await db
          .select(columns)
          .from(appointments)
          .where(and(inReview(), inArray(appointments.clientKey, noShowClients), localDateBetween(historyFrom, addDays(from, -1))))
          .orderBy(asc(appointments.clientKey), asc(appointments.startsAt))
          .limit(MAX_ROWS);

  const weekClients = [...new Set(weekRows.map((r) => r.clientKey))];
  const flags: FlagRow[] = await db
    .select({ clientKey: clientFlags.clientKey, depositRequired: clientFlags.depositRequired, noShowsClearedThrough: clientFlags.noShowsClearedThrough })
    .from(clientFlags)
    .where(and(inArray(clientFlags.mark, [...REVIEW_MARKS]), inArray(clientFlags.clientKey, weekClients)));

  // The week's proposals: only the code, the call and where it stands, never the worker's reason.
  const weekProposals: WeekProposal[] = await db.select({ clientKey: proposals.clientKey, call: proposals.call, status: proposals.status }).from(proposals).where(eq(proposals.weekStart, weekStart));

  const [rule] = await db.select({ strikes: settings.noShowStrikes }).from(settings).where(eq(settings.id, 1));
  const content = buildDelivery({ weekStart, weekRows, historyRows, flags, proposals: weekProposals, strikes: rule?.strikes ?? 2 });
  return { content, mark: deliveryMark([...weekRows, ...historyRows]) };
}

// Makes and saves one delivery for a week. Null when the week has no records to deliver.
// "test" marks it as my own test, so every log line about it says so.
export async function makeDelivery(weekStart: LocalDate, test = false, now: Date = new Date()): Promise<MadeDelivery | null> {
  const built = await readForDelivery(weekStart);
  if (!built) return null;
  const token = newToken();
  const expires = expiresAt(now);
  const [saved] = await getDb()
    .insert(deliveries)
    .values({ weekStart, mark: built.mark, tokenHash: tokenHash(token), content: built.content, dryRun: true, expiresAt: expires, test })
    .returning({ id: deliveries.id, seq: deliveries.seq });
  return { id: saved.id, seq: saved.seq ?? 0, test, token, expiresAt: expires, content: built.content, mark: built.mark };
}

// Stops one delivery's link. True when it was revoked now; false when there's no such delivery
// or it was already revoked (a repeat changes nothing).
export async function revokeDelivery(id: string): Promise<boolean> {
  const rows = await getDb()
    .update(deliveries)
    .set({ revokedAt: new Date() })
    .where(and(eq(deliveries.id, id), isNull(deliveries.revokedAt)))
    .returning({ id: deliveries.id });
  return rows.length === 1;
}

// One delivery as the status page lists it. Deliberately no key and no fingerprint.
export type DeliveryLine = { id: string; seq: number; test: boolean; weekStart: string; mark: string; createdAt: string; expiresAt: string; revokedAt: string | null; appointments: number };

// The newest deliveries, newest first.
export async function recentDeliveries(limit = 20): Promise<DeliveryLine[]> {
  const rows = await getDb()
    .select({ id: deliveries.id, seq: deliveries.seq, test: deliveries.test, weekStart: deliveries.weekStart, mark: deliveries.mark, createdAt: deliveries.createdAt, expiresAt: deliveries.expiresAt, revokedAt: deliveries.revokedAt, content: deliveries.content })
    .from(deliveries)
    .orderBy(desc(deliveries.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    seq: r.seq ?? 0,
    test: r.test,
    weekStart: r.weekStart,
    mark: r.mark,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
    appointments: (r.content as DeliveryContent).totals?.appointments ?? 0,
  }));
}

// What a link's key opens:
//   open     the one delivery it belongs to, which may be shown (with its number and test flag)
//   closed   it belongs to a delivery that may not be shown (expired, revoked, or not sample/recipient)
//   unknown  it belongs to no delivery
// The visitor is told the same thing for closed and unknown; only the log tells them apart.
export type OpenResult =
  | { kind: "open"; id: string; seq: number; test: boolean; content: DeliveryContent }
  | { kind: "closed"; id: string }
  | { kind: "unknown" };

// Looks a key up by its fingerprint, read-only. The key itself is never stored or compared as text.
export async function openDelivery(token: string, now: Date = new Date()): Promise<OpenResult> {
  const [found] = await getDb()
    .select({ id: deliveries.id, seq: deliveries.seq, test: deliveries.test, mark: deliveries.mark, expiresAt: deliveries.expiresAt, revokedAt: deliveries.revokedAt, content: deliveries.content })
    .from(deliveries)
    .where(eq(deliveries.tokenHash, tokenHash(token)))
    .limit(1);
  if (!found) return { kind: "unknown" };
  if (!isOpenable(found, now)) return { kind: "closed", id: found.id };
  return { kind: "open", id: found.id, seq: found.seq ?? 0, test: found.test, content: found.content as DeliveryContent };
}
