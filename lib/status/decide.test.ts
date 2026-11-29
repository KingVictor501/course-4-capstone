// lib/status/decide.test.ts
// WHAT IT'S FOR: checks the rules behind the Approve and Reject buttons with no database: what the
// buttons may send, and that a request from another site is refused. Run with `npm test`.
// WHY THE NAME: tests for lib/status/decide.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { decideInput, planApply, sameOrigin } from "./decide";

const ID = "0b7c1d2e-3f4a-4b6c-8d9e-0a1b2c3d4e5f";

test("the buttons may send a proposal ID and approve or reject, and nothing else", () => {
  assert.equal(decideInput.safeParse({ id: ID, decision: "approve" }).success, true);
  assert.equal(decideInput.safeParse({ id: ID, decision: "reject" }).success, true);
  assert.equal(decideInput.safeParse({ id: ID, decision: "approved" }).success, false);
  assert.equal(decideInput.safeParse({ id: "c-002", decision: "approve" }).success, false, "not an ID");
  assert.equal(decideInput.safeParse({ id: ID, decision: "approve", status: "approved" }).success, false, "extra fields refused");
  assert.equal(decideInput.safeParse(null).success, false);
});

test("only a request from this same site is allowed", () => {
  const mine = (origin?: string) => new Request("https://course-4-capstone.vercel.app/api/admin/decide", { method: "POST", headers: origin ? { origin } : {} });
  assert.equal(sameOrigin(mine("https://course-4-capstone.vercel.app")), true);
  assert.equal(sameOrigin(mine("https://evil.example")), false, "another site");
  assert.equal(sameOrigin(mine()), false, "no Origin header");
  assert.equal(sameOrigin(mine("not a url")), false);
});

test("approving a deposit sets the flag, approving a pass clears through the week's Saturday, and hand-offs change nothing", () => {
  assert.deepEqual(planApply("deposit", "2026-11-17"), { field: "deposit_required", after: "true" });
  assert.deepEqual(planApply("pass", "2026-11-17"), { field: "no_shows_cleared_through", after: "2026-11-21" });
  for (const call of ["close_call", "suspicious", "mismatch", "clear", ""]) {
    assert.equal(planApply(call, "2026-11-17"), null, call);
  }
});
