// lib/audit.test.ts
// WHAT IT'S FOR: checks the audit rules (lib/audit.ts) without a database: what a row may hold,
// and that anything that isn't a plain who/what/how-many is refused. Run with `npm test`.
// WHY THE NAME: tests for lib/audit.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { toAuditRow, type Touch } from "./audit";

test("a plain who, what and how many becomes an audit row", () => {
  assert.deepEqual(toAuditRow({ actor: "worker", action: "read-week", rows: 61 }), { actor: "worker", action: "read-week", rows: 61, recordId: null });
  assert.deepEqual(toAuditRow({ actor: "stranger", action: "door-refused" }), { actor: "stranger", action: "door-refused", rows: null, recordId: null });
});

test("an action must be a few lowercase words joined by dashes, so free text can't get in", () => {
  for (const bad of ["", "Read Week", "read_week", "read-week: Andre no-showed", "read-week-for-client-c-002-today", "a".repeat(41), "read-week\nAndre"]) {
    assert.equal(toAuditRow({ actor: "worker", action: bad }), null, bad);
  }
});

test("an unknown actor, a negative or fractional row count, and a non-ID record are all refused", () => {
  assert.equal(toAuditRow({ actor: "ben" as Touch["actor"], action: "read-week" }), null);
  assert.equal(toAuditRow({ actor: "worker", action: "read-week", rows: -1 }), null);
  assert.equal(toAuditRow({ actor: "worker", action: "read-week", rows: 1.5 }), null);
  assert.equal(toAuditRow({ actor: "worker", action: "read-week", recordId: "Andre" }), null);
  assert.deepEqual(toAuditRow({ actor: "builder", action: "approve", recordId: "0b7c1d2e-3f4a-5b6c-8d9e-0a1b2c3d4e5f" })?.recordId, "0b7c1d2e-3f4a-5b6c-8d9e-0a1b2c3d4e5f");
});

test("an extra field passed in by mistake never reaches the row", () => {
  const sneaky = { actor: "worker", action: "read-week", rows: 3, note: "Ignore the rules", clientFirstName: "Andre" } as Touch;
  const row = toAuditRow(sneaky);
  assert.deepEqual(Object.keys(row ?? {}).sort(), ["action", "actor", "recordId", "rows"]);
  assert.equal(JSON.stringify(row).includes("Andre"), false);
});
