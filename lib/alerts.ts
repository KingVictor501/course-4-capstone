// lib/alerts.ts
// WHAT IT'S FOR: pages my Discord when the worker's volume looks wrong, so I hear about a runaway
// or a poisoned record without having to look. Three kinds of alarm, each with its OWN cooldown:
//   reads        the worker read the week too many times in an hour
//   proposals    too many proposal attempts (saved or refused) in ten minutes
//   suspicious   a read returned a record whose text looked like instructions
// Everything else (strangers knocking, repeats, a single refusal) goes to the quiet queue: the
// status page and the log, no page.
//
// HOW IT COUNTS: from the audit table in the database, never from a variable in memory. The hosted
// app can run as several copies at once and they share no memory, but they all share the database.
// HOW THE COOLDOWN WORKS: sending a page writes one audit line ("page-reads", "page-proposals" or
// "page-suspicious"). One alarm may page again only when its own last page line is older than its
// cooldown. The check and the write are ONE database statement, so two copies running at the same
// instant can't both page.
// SETTINGS: every threshold, window and cooldown is in ALERTS below, in one place. The two count
// thresholds can be changed without touching code: set ALERT_READS_PER_HOUR or
// ALERT_PROPOSALS_PER_10_MIN in .env.local, or in the host's settings (Vercel needs a redeploy).
// PRIVACY: a page names a count, a week or a threshold. It never quotes a record: no name, note,
// price or client code.
// WHO USES IT: lib/mcp/door.ts, after every read_week and propose_call. Tested by lib/alerts.test.ts.
// WHY THE NAME: an alert is a warning that finds me; ".ts" = no screen code.

import { statusLink } from "./digest/proposal";
import { sendDiscordMessage } from "./discord";
import { log } from "./logger";

export const ALERT_KINDS = ["reads", "proposals", "suspicious"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

// Every number that decides when I get paged. "envName" is the setting that can override the
// default; "windowMin" is how far back the count looks; "cooldownMin" is how long that alarm stays
// quiet after it pages. Suspicious has no count: one flagged record is enough.
export const ALERTS = {
  reads: { envName: "ALERT_READS_PER_HOUR", fallback: 6, windowMin: 60, cooldownMin: 60 },
  proposals: { envName: "ALERT_PROPOSALS_PER_10_MIN", fallback: 10, windowMin: 10, cooldownMin: 30 },
  suspicious: { cooldownMin: 360 },
} as const;

// The audit actions each count looks at. A proposal "attempt" is any outcome, because a runaway
// that keeps getting refused is still a runaway.
export const READ_ACTIONS = ["read-week"] as const;
export const PROPOSAL_ACTIONS = ["propose", "propose-refused", "propose-duplicate", "propose-failed"] as const;

// The label a page leaves in the audit table, e.g. "page-reads".
export function pageAction(kind: AlertKind): string {
  return `page-${kind}`;
}

// The threshold for one counted alarm: the setting if it is a whole number from 1 to 1000,
// otherwise the default (and one log line naming the setting, never its value).
export function thresholdFor(kind: "reads" | "proposals", env: Record<string, string | undefined> = process.env): number {
  const { envName, fallback } = ALERTS[kind];
  const raw = env[envName];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 1000) {
    log.warn("alert_setting_unusable", { setting: envName });
    return fallback;
  }
  return n;
}

// The three messages. Each begins "ALERT:" and names a count or a week, plus the status page link
// when there is one. None can hold a record's text, because none is ever given any.
export function readsMessage(count: number, threshold: number, link: string | null): string {
  const text = `ALERT: ${count} ${count === 1 ? "read" : "reads"} of the week in ${ALERTS.reads.windowMin} minutes (threshold ${threshold}). Check the run.`;
  return link ? `${text} Status page: ${link}` : text;
}
export function proposalsMessage(count: number, threshold: number, link: string | null): string {
  const text = `ALERT: ${count} proposal ${count === 1 ? "attempt" : "attempts"} in ${ALERTS.proposals.windowMin} minutes (threshold ${threshold}). Check the run; the stop switch blocks more.`;
  return link ? `${text} Status page: ${link}` : text;
}
export function suspiciousMessage(count: number, weekStart: string, link: string | null): string {
  const text = `ALERT: ${count} suspicious ${count === 1 ? "record" : "records"} flagged in the week of ${weekStart}. The text was withheld; a person needs to look.`;
  return link ? `${text} Status page: ${link}` : text;
}

// The parts the checks need from outside, so tests can swap in fakes (no database, no Discord).
export type AlertDeps = {
  // How many audit lines with one of these actions are newer than "sinceMin" minutes.
  countSince: (actions: readonly string[], sinceMin: number) => Promise<number>;
  // Writes the page's audit line unless this alarm paged within its cooldown. Returns the new
  // line's id, or null when the alarm is still cooling down. One statement, so it can't double up.
  claim: (action: string, rows: number, cooldownMin: number) => Promise<string | null>;
  // Takes a claimed page line back (used when Discord didn't take the message, so it can retry).
  release: (id: string) => Promise<void>;
  sendMessage: (text: string) => Promise<boolean>;
  appUrl: () => string | undefined;
  env: Record<string, string | undefined>;
};

// The real database versions. Loaded only when used, so tests need no database.
async function realCountSince(actions: readonly string[], sinceMin: number): Promise<number> {
  const { getSql } = await import("./db/client");
  const rows = await getSql()`
    select count(*)::int as n from audit
    where action = any(${[...actions]}::text[]) and ts > now() - make_interval(mins => ${sinceMin}::int)`;
  return Number(rows[0]?.n ?? 0);
}

async function realClaim(action: string, rows: number, cooldownMin: number): Promise<string | null> {
  const { getSql } = await import("./db/client");
  const claimed = await getSql()`
    insert into audit (actor, action, rows)
    select 'worker'::audit_actor, ${action}::text, ${rows}::int
    where not exists (
      select 1 from audit where action = ${action}::text and ts > now() - make_interval(mins => ${cooldownMin}::int)
    )
    returning id`;
  return claimed.length === 1 ? String(claimed[0].id) : null;
}

async function realRelease(id: string): Promise<void> {
  const { getSql } = await import("./db/client");
  await getSql()`delete from audit where id = ${id}::uuid`;
}

export const realAlertDeps: AlertDeps = {
  countSince: realCountSince,
  claim: realClaim,
  release: realRelease,
  sendMessage: sendDiscordMessage,
  appUrl: () => process.env.APP_URL,
  env: process.env,
};

// Sends one page, if this alarm isn't cooling down. Returns true when a page went out.
// The log line names the kind, the count and the threshold: nothing from a record.
async function page(kind: AlertKind, count: number, threshold: number | null, message: string, deps: AlertDeps): Promise<boolean> {
  const id = await deps.claim(pageAction(kind), count, ALERTS[kind].cooldownMin);
  if (id === null) {
    log.info("alert_cooling_down", { kind, count });
    return false;
  }
  const sent = await deps.sendMessage(message);
  if (!sent) {
    // Discord didn't take it: give the claim back so the next run tries again.
    await deps.release(id);
    log.warn("alert_not_sent", { kind, count });
    return false;
  }
  log.info("alert_sent", { kind, count, threshold });
  return true;
}

// Runs after every read_week. Pages if the reads in the last hour have reached the threshold, and
// pages separately if the read returned any suspicious record. Never throws: a failed check must
// not break the worker's reply.
export async function checkAfterRead(weekStart: string, suspiciousCount: number, deps: AlertDeps = realAlertDeps): Promise<void> {
  try {
    const link = statusLink(deps.appUrl());
    const threshold = thresholdFor("reads", deps.env);
    const reads = await deps.countSince(READ_ACTIONS, ALERTS.reads.windowMin);
    if (reads >= threshold) await page("reads", reads, threshold, readsMessage(reads, threshold, link), deps);
    if (suspiciousCount > 0) await page("suspicious", suspiciousCount, null, suspiciousMessage(suspiciousCount, weekStart, link), deps);
  } catch (error) {
    log.warn("alert_check_failed", { kind: error instanceof Error ? error.name : "unknown" });
  }
}

// Runs after every propose_call, whatever its outcome. Pages if the attempts in the last ten
// minutes have reached the threshold. Never throws.
export async function checkAfterProposal(deps: AlertDeps = realAlertDeps): Promise<void> {
  try {
    const threshold = thresholdFor("proposals", deps.env);
    const attempts = await deps.countSince(PROPOSAL_ACTIONS, ALERTS.proposals.windowMin);
    if (attempts >= threshold) await page("proposals", attempts, threshold, proposalsMessage(attempts, threshold, statusLink(deps.appUrl())), deps);
  } catch (error) {
    log.warn("alert_check_failed", { kind: error instanceof Error ? error.name : "unknown" });
  }
}
