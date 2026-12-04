// lib/delivery/build.ts
// WHAT IT'S FOR: turns one week's records into the review Ben opens from his private link (the
// "content" saved with each delivery). App code writes every word of it from counts and codes, so
// nothing the worker wrote, and nothing written inside a record, ever reaches Ben's page.
//   buildDelivery   the week's rows, the clients' past 12 months, the approvals' flags and the
//                   week's proposals in; the saved review out
//   deliverySummary the short summary at the top, written from counts only
//   noShowWords     one client's no-shows in plain words, e.g. "2 no-shows in 12 months", or
//                   "no-shows cleared by a pass" when an approved pass cleared them all
//
// WHAT IT SHOWS: each barber's completed visits, no-shows (a no-show an approved pass has cleared is
// counted as "cleared" instead), cancellations and bookings still waiting; every client who
// no-showed this week and is at the strike line or past it (none left out, even one with a pass);
// every client with a proposal this week and where it stands; who is on deposit; and how many
// records had their text withheld for a person to check.
// WHAT IT NEVER SHOWS: a note, a price, spend, a service list, or any text the injection screen
// withheld. Rows are screened first (lib/digest/week.ts screenRow), so a first name or barber name
// that reads like instructions arrives already replaced.
// TEST RECORDS: every row passed in must be marked sample or recipient. One marked test (or
// anything else) stops the build with an error, so a test record can never reach a delivery, even
// if a query upstream is wrong.
// WHO USES IT: the deliver route (step 3). Tested by lib/delivery/build.test.ts.
// WHY THE NAME: it builds a delivery; ".ts" = no screen code.

import type { ProposalCall } from "../digest/proposal";
import { isReviewable, type RecordMark } from "../digest/marks";
import type { LocalDate } from "../digest/rules";
import { isCleared, screenRow, weekBounds, type FlagRow, type RawRow } from "../digest/week";

// The shape of the saved review. "version" lets a later change read older deliveries safely.
export const CONTENT_VERSION = 1;

// One appointment as the build receives it: the row the door reads, plus its mark.
export type DeliveryRow = RawRow & { mark: RecordMark };

// Where a proposal stands, in the words the page uses.
export type ProposalStanding = "proposed" | "approved" | "turned_down";

// One proposal for the week, as the build receives it (never its reason: that's the worker's words).
export type WeekProposal = { clientKey: string; call: ProposalCall; status: ProposalStanding };

// One barber's week.
export type BarberWeek = { barber: string; completed: number; noShows: number; cleared: number; cancelled: number; waiting: number };

// Where a listed client stands:
//   watching          at the strike line (2 no-shows in 12 months): Ben keeps an eye on them
//   needs_look        past it, and no proposal yet: waiting for the worker's look
//   proposed          a proposal is waiting for my yes
//   approved          I approved this week's proposal
//   turned_down       I turned this week's proposal down
export type ClientStanding = "watching" | "needs_look" | ProposalStanding;

// One listed client. "noShowsInYear" counts the no-shows that still count (cleared ones don't),
// this week's included. "call" is the proposal's call when there is one.
export type DeliveryClient = {
  clientKey: string;
  firstName: string;
  noShowsInYear: number;
  standing: ClientStanding;
  call: ProposalCall | null;
  onDeposit: boolean;
};

export type DeliveryContent = {
  version: typeof CONTENT_VERSION;
  week: { from: LocalDate; to: LocalDate };
  totals: { appointments: number; completed: number; noShows: number; cleared: number; cancelled: number; waiting: number };
  barbers: BarberWeek[];
  clients: DeliveryClient[];
  // Records in the week whose text was withheld because it read like instructions.
  withheld: number;
  // The short summary at the top of the page (not a record's note: records' notes are never shown).
  summary: string;
};

export type BuildInput = {
  weekStart: LocalDate;
  // The week's appointments.
  weekRows: DeliveryRow[];
  // The past 12 months (before the week) of the clients who no-showed this week.
  historyRows: DeliveryRow[];
  // What approvals have set on the week's clients.
  flags: FlagRow[];
  // The week's proposals.
  proposals: WeekProposal[];
  // Ben's strike line: no-shows in 12 months before a client is listed (settings, default 2).
  strikes: number;
};

// Stops the build if any row isn't marked sample or recipient. The message names no record.
function assertReviewable(rows: DeliveryRow[]): void {
  if (rows.some((r) => !isReviewable(r.mark))) throw new Error("A record not marked sample or recipient reached the delivery build.");
}

// "1 thing" or "2 things".
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

// The short summary at the top of Ben's page, from counts only.
export function deliverySummary(content: Omit<DeliveryContent, "summary">): string {
  const t = content.totals;
  const count = (s: ClientStanding) => content.clients.filter((c) => c.standing === s).length;
  const parts = [
    `${plural(t.appointments, "appointment", "appointments")}: ${t.completed} completed, ${plural(t.noShows, "no-show", "no-shows")}, ${t.cancelled} cancelled.`,
  ];
  if (t.cleared > 0) parts.push(`${plural(t.cleared, "no-show was", "no-shows were")} already cleared by a pass.`);
  const watching = count("watching");
  const needsLook = count("needs_look");
  const waiting = count("proposed");
  if (watching > 0) parts.push(`${plural(watching, "client is", "clients are")} at the strike line (watching).`);
  if (needsLook > 0) parts.push(`${plural(needsLook, "client is", "clients are")} past it and still need a look.`);
  if (waiting > 0) parts.push(`${plural(waiting, "call is", "calls are")} waiting for a yes.`);
  if (content.withheld > 0) parts.push(`${plural(content.withheld, "record had its", "records had their")} text withheld for a person to check.`);
  if (watching + needsLook + waiting === 0 && content.withheld === 0) parts.push("Nothing needs a decision this week.");
  return parts.join(" ");
}

// One client's no-shows in plain words. A client whose approved pass cleared every no-show reads
// "no-shows cleared by a pass", so Ben doesn't think they never missed one.
export function noShowWords(client: Pick<DeliveryClient, "noShowsInYear" | "standing" | "call">): string {
  if (client.noShowsInYear === 0 && client.standing === "approved" && client.call === "pass") return "no-shows cleared by a pass";
  return `${plural(client.noShowsInYear, "no-show", "no-shows")} in 12 months`;
}

// Builds the saved review. Pure: no database, no clock, so it can be tested on its own.
export function buildDelivery(input: BuildInput): DeliveryContent {
  assertReviewable(input.weekRows);
  assertReviewable(input.historyRows);
  const { from, to } = weekBounds(input.weekStart);
  // Screen every row (instruction-like text is replaced) and note which no-shows a pass cleared.
  const week = input.weekRows.map((r) => ({ ...screenRow(r), cleared: isCleared(r, input.flags) }));
  const history = input.historyRows.map((r) => ({ ...screenRow(r), cleared: isCleared(r, input.flags) }));

  // Each barber's counts, barbers in alphabetical order.
  const byBarber = new Map<string, BarberWeek>();
  for (const r of week) {
    const b = byBarber.get(r.barber) ?? { barber: r.barber, completed: 0, noShows: 0, cleared: 0, cancelled: 0, waiting: 0 };
    if (r.status === "completed") b.completed += 1;
    else if (r.status === "no_show") (r.cleared ? (b.cleared += 1) : (b.noShows += 1));
    else if (r.status === "cancelled") b.cancelled += 1;
    else b.waiting += 1;
    byBarber.set(r.barber, b);
  }
  const barbers = [...byBarber.values()].sort((a, b) => a.barber.localeCompare(b.barber));
  const sum = (key: keyof Omit<BarberWeek, "barber">) => barbers.reduce((n, b) => n + b[key], 0);
  const totals = { appointments: week.length, completed: sum("completed"), noShows: sum("noShows"), cleared: sum("cleared"), cancelled: sum("cancelled"), waiting: sum("waiting") };

  // The no-shows that still count, per client, over the year and this week.
  const counting = (rows: typeof week, key: string) => rows.filter((r) => r.clientKey === key && r.status === "no_show" && !r.cleared).length;
  const firstNameOf = (key: string) => week.find((r) => r.clientKey === key)?.clientFirstName ?? history.find((r) => r.clientKey === key)?.clientFirstName ?? "";
  const onDeposit = (key: string) => input.flags.some((f) => f.clientKey === key && f.depositRequired);

  // Listed: every client with a counting no-show this week who is at or past the strike line, and
  // every client with a proposal this week.
  const listed = new Set<string>();
  for (const r of week) {
    if (r.status !== "no_show" || r.cleared) continue;
    if (counting(week, r.clientKey) + counting(history, r.clientKey) >= input.strikes) listed.add(r.clientKey);
  }
  for (const p of input.proposals) listed.add(p.clientKey);

  const clients: DeliveryClient[] = [...listed].sort().map((key) => {
    const noShowsInYear = counting(week, key) + counting(history, key);
    const proposal = input.proposals.find((p) => p.clientKey === key);
    const standing: ClientStanding = proposal ? proposal.status : noShowsInYear > input.strikes ? "needs_look" : "watching";
    return { clientKey: key, firstName: firstNameOf(key), noShowsInYear, standing, call: proposal?.call ?? null, onDeposit: onDeposit(key) };
  });

  const withheld = week.filter((r) => r.suspicious).length;
  const content = { version: CONTENT_VERSION, week: { from, to }, totals, barbers, clients, withheld } as const;
  return { ...content, summary: deliverySummary(content) };
}
