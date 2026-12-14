// lib/delivery/store.test.ts
// WHAT IT'S FOR: checks the parts of lib/delivery/store.ts that need no database: what the
// Deliveries buttons may send, which week the form starts on, and the mark a new delivery carries.
// Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/store.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { deliverInput, deliveryMark, DRY_RUN_DESTINATION, lastFullWeek } from "./store";

test("a delivery can be marked as my own test, but only with a real true or false", () => {
  assert.equal(deliverInput.safeParse({ action: "make", weekStart: "2026-11-17", test: true }).success, true);
  assert.equal(deliverInput.safeParse({ action: "make", weekStart: "2026-11-17", test: false }).success, true);
  for (const bad of ["yes", 1, null, "true"]) {
    assert.equal(deliverInput.safeParse({ action: "make", weekStart: "2026-11-17", test: bad }).success, false, JSON.stringify(bad));
  }
  assert.equal(deliverInput.safeParse({ action: "revoke", id: "5f0b8d2e-4b1a-4c3d-9e8f-0a1b2c3d4e5f", test: true }).success, false, "revoke takes no test flag");
});

test("the buttons may send only 'make' with a Tuesday, or 'revoke' with a delivery ID", () => {
  assert.equal(deliverInput.safeParse({ action: "make", weekStart: "2026-11-17" }).success, true);
  assert.equal(deliverInput.safeParse({ action: "revoke", id: "5f0b8d2e-4b1a-4c3d-9e8f-0a1b2c3d4e5f" }).success, true);
  for (const bad of [
    { action: "make", weekStart: "2026-11-18" }, // a Wednesday
    { action: "make", weekStart: "2026-02-30" },
    { action: "make" },
    { action: "make", weekStart: "2026-11-17", extra: 1 }, // anything extra is refused
    { action: "revoke", id: "not-an-id" },
    { action: "revoke" },
    { action: "send", weekStart: "2026-11-17" },
    { action: "make", weekStart: "2026-11-17", id: "5f0b8d2e-4b1a-4c3d-9e8f-0a1b2c3d4e5f" },
    null,
    "make",
  ]) {
    assert.equal(deliverInput.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("the form starts on the most recent week that has ended, in shop time", () => {
  // Friday 2026-12-04 (Eastern): this week (Tue Dec 1 to Sat Dec 5) hasn't ended, so last week.
  assert.equal(lastFullWeek(new Date("2026-12-04T15:00:00Z")), "2026-11-24");
  // Sunday 2026-12-06: the week of Dec 1 ended on Saturday.
  assert.equal(lastFullWeek(new Date("2026-12-06T15:00:00Z")), "2026-12-01");
  // Monday and Tuesday still point at the week that ended on Saturday.
  assert.equal(lastFullWeek(new Date("2026-12-07T15:00:00Z")), "2026-12-01");
  assert.equal(lastFullWeek(new Date("2026-12-08T15:00:00Z")), "2026-12-01");
  // Saturday itself: the week is still running.
  assert.equal(lastFullWeek(new Date("2026-12-05T15:00:00Z")), "2026-11-24");
  // 1 a.m. UTC Sunday is still Saturday evening in the shop.
  assert.equal(lastFullWeek(new Date("2026-12-06T01:00:00Z")), "2026-11-24");
});

test("a delivery is marked recipient only when every record in it is; otherwise sample", () => {
  assert.equal(deliveryMark([{ mark: "recipient" }, { mark: "recipient" }]), "recipient");
  assert.equal(deliveryMark([{ mark: "recipient" }, { mark: "sample" }]), "sample");
  assert.equal(deliveryMark([{ mark: "sample" }]), "sample");
  assert.equal(deliveryMark([]), "sample");
});

test("the dry-run destination names a place, never an address", () => {
  assert.equal(/https?:|webhook|discord\.com/i.test(DRY_RUN_DESTINATION), false);
  assert.match(DRY_RUN_DESTINATION, /not posted/);
});
