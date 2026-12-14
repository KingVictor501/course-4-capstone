// lib/status/status.test.ts
// WHAT IT'S FOR: automated checks of the status page's rules (no database): reading the log
// viewer's filters from the URL safely. Run with `npm test`.
// WHY THE NAME: tests for lib/status/.

import { test } from "node:test";
import assert from "node:assert/strict";
import { auditDay, auditTime, formatAuditLine, logTime, parseLogFilters } from "./rules";

test("log filters are read safely from the URL", () => {
  const f = parseLogFilters({ level: "error", event: " request_failed ", route: "/api/mcp", range: "7d" });
  assert.equal(f.level, "error");
  assert.equal(f.event, "request_failed", "trimmed");
  assert.equal(f.rangeHours, 24 * 7);
  assert.equal(f.hideDebug, true, "debug hidden unless asked for");
  const bad = parseLogFilters({ level: "loud", range: "forever", event: "x".repeat(500) });
  assert.equal(bad.level, null, "an unknown level is ignored");
  assert.equal(bad.range, "24h", "an unknown range falls back to 24 hours");
  assert.equal(bad.event?.length, 80, "long text is capped");
  assert.equal(parseLogFilters({ debug: "1" }).hideDebug, false);
});

test("an audit line reads like '18:15:08 worker read-week 61 rows', in shop time", () => {
  // 23:15:08 UTC on 28 Nov is 18:15:08 in New York (EST, UTC-5).
  const ts = "2026-11-28T23:15:08.000Z";
  assert.equal(auditTime(ts), "18:15:08");
  assert.equal(auditDay(ts), "Nov 28");
  assert.equal(formatAuditLine({ ts, actor: "worker", action: "read-week", rows: 61 }), "18:15:08 worker read-week 61 rows");
  assert.equal(formatAuditLine({ ts, actor: "worker", action: "read-week", rows: 1 }), "18:15:08 worker read-week 1 row");
  assert.equal(formatAuditLine({ ts, actor: "stranger", action: "door-refused", rows: null }), "18:15:08 stranger door-refused");
});

test("midnight shows as 00:xx, not 24:xx, and summer time uses UTC-4", () => {
  assert.equal(auditTime("2026-11-29T05:05:00.000Z"), "00:05:00");
  assert.equal(auditTime("2026-07-04T17:00:00.000Z"), "13:00:00");
});

test("a log line's time is shown in shop time, not UTC", () => {
  // 17:09:12 UTC on 29 Nov is 12:09:12 p.m. in New York (EST, UTC-5).
  assert.equal(logTime("2026-11-29T17:09:12.000Z"), "Nov 29, 12:09:12 PM");
  // In summer the shop is UTC-4.
  assert.equal(logTime("2026-07-04T17:00:00.000Z"), "Jul 4, 1:00:00 PM");
});

test("the log viewer can show as far back as the logs are kept", async () => {
  const { LOG_RETENTION_DAYS } = await import("../logger");
  const { LOG_RANGES } = await import("./rules");
  const longest = Math.max(...Object.values(LOG_RANGES).map((r) => r.hours));
  assert.equal(LOG_RETENTION_DAYS, 90);
  assert.ok(longest >= LOG_RETENTION_DAYS * 24, "the longest range reaches the oldest kept line");
  assert.equal(parseLogFilters({ range: "90d" }).rangeHours, 24 * 90);
});
