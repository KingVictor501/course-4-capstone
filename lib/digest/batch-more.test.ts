// lib/digest/batch-more.test.ts
// WHAT IT'S FOR: checks the three extra weeks (lib/digest/batch-more.ts): all made up and marked
// "sample", open days only, no clash with the first batch, running counts right, and the clients the
// first batch uses for special checks left alone. No database needed. Run with `npm test`.
// WHY THE NAME: tests for lib/digest/batch-more.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { findInjectionRule } from "../injection";
import { BATCH, recordId } from "./batch";
import { MORE_BATCH, MORE_WEEKS } from "./batch-more";
import { isReviewable } from "./marks";
import { daysBetween, weekday } from "./rules";

test("every new record is made up, marked sample, readable by the worker, and carries no note", () => {
  assert.ok(MORE_BATCH.length >= 24);
  for (const r of MORE_BATCH) {
    assert.equal(r.mark, "sample", r.key);
    assert.ok(isReviewable(r.mark), r.key);
    assert.equal(r.note, null, "no notes, so nothing here can hold an instruction");
    assert.equal(findInjectionRule(`${r.services} ${r.clientFirstName} ${r.barber}`), null, r.key);
    assert.match(r.clientFirstName, /^[A-Z][a-z]+$/);
  }
});

test("every visit is Tuesday to Saturday, from Nov 24 to Dec 12, never on Thanksgiving, and never on a Monday", () => {
  for (const r of MORE_BATCH) {
    assert.ok(weekday(r.date) >= 2 && weekday(r.date) <= 6, r.key);
    assert.ok(r.date >= "2026-11-24" && r.date <= "2026-12-12", r.key);
    assert.notEqual(r.date, "2026-11-26", "the shop is closed on Thanksgiving");
  }
  for (const week of MORE_WEEKS) assert.ok(MORE_BATCH.filter((r) => daysBetween(week, r.date) >= 0 && daysBetween(week, r.date) <= 4).length >= 8, week);
});

test("keys and IDs are unique, and none clashes with the first batch, so loading twice can't duplicate", () => {
  const keys = MORE_BATCH.map((r) => r.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(keys.map(recordId)).size, keys.length);
  const old = new Set(BATCH.map((r) => recordId(r.key)));
  assert.ok(keys.every((k) => !old.has(recordId(k))));
  assert.equal(new Set(MORE_BATCH.map((r) => `${r.clientKey}:${r.date}`)).size, MORE_BATCH.length, "no client twice on one day");
});

test("the first batch's special clients are left alone", () => {
  const untouched = new Set(["c-002", "c-003", "c-004", "c-005", "c-006", "c-007", "c-008", "c-009", "c-010"]);
  assert.deepEqual(MORE_BATCH.filter((r) => untouched.has(r.clientKey)), []);
});

test("Andre's Dec 4 no-show is his third in 12 months, and every running count matches the visits", () => {
  const andre = MORE_BATCH.find((r) => r.key === "c-001:2026-12-04");
  assert.equal(andre?.status, "no_show");
  assert.equal(andre?.noShowCount, 3);
  const all = [...BATCH, ...MORE_BATCH];
  for (const r of MORE_BATCH) {
    const expected = all.filter((v) => v.clientKey === r.clientKey && v.status === "no_show" && daysBetween(v.date, r.date) >= 0 && daysBetween(v.date, r.date) < 365).length;
    assert.equal(r.noShowCount, expected, r.key);
  }
});

test("each client keeps one barber, one service and one time, and no new client has more than one no-show", () => {
  for (const key of new Set(MORE_BATCH.map((r) => r.clientKey))) {
    const mine = MORE_BATCH.filter((r) => r.clientKey === key);
    assert.equal(new Set(mine.map((r) => `${r.barber}|${r.services}|${r.priceCents}|${r.time}`)).size, 1, key);
    if (key !== "c-001") assert.ok(mine.filter((r) => r.status === "no_show").length <= 1, key);
  }
});
