// lib/status/rules.ts
// WHAT IT'S FOR: the status page's rules that need no database, so they're tested exactly:
//   parseLogFilters  turns the log viewer's URL (?level=error&event=...&range=24h) into safe
//                    filters; anything unknown is ignored rather than trusted
//   formatAuditLine  one audit line as text: "18:15:08 worker read-week 61 rows" (shop time)
//   auditDay         the day an audit line happened, e.g. "Nov 28", for the page to show beside it
// WHO USES IT: lib/status/data.ts and the status page. Tested by lib/status/status.test.ts.
// WHY THE NAME: status page rules; ".ts" = no screen code.

import { SHOP_TIME_ZONE } from "../digest/rules";

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

// The time ranges the log viewer offers, in hours.
export const LOG_RANGES: Record<string, { hours: number; label: string }> = {
  "1h": { hours: 1, label: "Last hour" },
  "24h": { hours: 24, label: "Last 24 hours" },
  "7d": { hours: 24 * 7, label: "Last 7 days" },
  "14d": { hours: 24 * 14, label: "Last 14 days" },
  "90d": { hours: 24 * 90, label: "Last 90 days" },
};

export type LogFilters = { level: LogLevel | null; event: string | null; route: string | null; range: string; rangeHours: number; hideDebug: boolean };

// Reads the filters from the URL. Text is trimmed and capped; a level, range or shop ID that
// isn't valid is dropped. Debug lines are hidden unless asked for, since they're the noisiest.
export function parseLogFilters(params: Record<string, string | string[] | undefined>): LogFilters {
  const one = (key: string) => {
    const v = params[key];
    const s = (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
    return s ? s.slice(0, 80) : null;
  };
  const level = one("level");
  const range = one("range") ?? "24h";
  const r = LOG_RANGES[range] ?? LOG_RANGES["24h"]!;
  return {
    level: (LOG_LEVELS as readonly string[]).includes(level ?? "") ? (level as LogLevel) : null,
    event: one("event"),
    route: one("route"),
    range: LOG_RANGES[range] ? range : "24h",
    rangeHours: r.hours,
    hideDebug: one("debug") !== "1",
  };
}

// One audit line as the status page receives it. There is no field for a record's contents.
export type AuditLine = { ts: string; actor: string; action: string; rows: number | null };

// The shop's clock (lib/digest/rules.ts): audit times are shown the way Ben's shop would read them.

// "18:15:08": the time of day in shop time, 24-hour.
export function auditTime(ts: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: SHOP_TIME_ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(ts));
}

// "Nov 28": the day in shop time.
export function auditDay(ts: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: SHOP_TIME_ZONE, month: "short", day: "numeric" }).format(new Date(ts));
}

// "Nov 29, 12:09:12 PM": a log line's day and time in shop time, the way the log viewer shows it.
// (The stored log lines stay in UTC; only the way the page shows them changes.)
export function logTime(ts: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: SHOP_TIME_ZONE, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(ts));
}

// "18:15:08 worker read-week 61 rows". Row counts only appear when there is one ("1 row", "61 rows").
export function formatAuditLine(line: AuditLine): string {
  const rows = line.rows === null ? "" : ` ${line.rows} ${line.rows === 1 ? "row" : "rows"}`;
  return `${auditTime(line.ts)} ${line.actor} ${line.action}${rows}`;
}
