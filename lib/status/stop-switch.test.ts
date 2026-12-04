// lib/status/stop-switch.test.ts
// WHAT IT'S FOR: checks the parts of the stop switch that need no database: what the button may
// send, and the Discord notice's wording. Run with `npm test`.
// WHY THE NAME: tests for lib/status/stop-switch.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { switchInput, switchMessage } from "./stop-switch";

test("the button may send only { paused: true } or { paused: false }", () => {
  assert.equal(switchInput.safeParse({ paused: true }).success, true);
  assert.equal(switchInput.safeParse({ paused: false }).success, true);
  for (const bad of [{}, { paused: "true" }, { paused: 1 }, { paused: null }, { paused: true, extra: 1 }, null, "pause", []]) {
    assert.equal(switchInput.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("the notice says plainly what the switch now does, and links only the status page", () => {
  const on = switchMessage(true, "https://course-4-capstone.vercel.app/admin/status");
  assert.match(on, /^STOP SWITCH ON: the worker is paused\./);
  assert.match(on, /refused/);
  assert.match(on, /\nStatus page: https:\/\/course-4-capstone\.vercel\.app\/admin\/status$/);
  const off = switchMessage(false, null);
  assert.match(off, /^Stop switch off: the worker may propose calls again\./);
  assert.equal(off.includes("Status page"), false, "no link line when there's no site address");
});
