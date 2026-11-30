// lib/alerts.test.ts
// WHAT IT'S FOR: checks the volume alarms (lib/alerts.ts) with fakes, no database and no Discord:
// the thresholds and their one-place settings, an alarm pages at its threshold, each kind has its
// own cooldown, a failed send gives the cooldown back, and the messages name counts and never quote.
// Run with `npm test`.
// WHY THE NAME: tests for lib/alerts.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALERTS,
  checkAfterProposal,
  checkAfterRead,
  pageAction,
  proposalsMessage,
  readsMessage,
  suspiciousMessage,
  thresholdFor,
  type AlertDeps,
} from "./alerts";

// A fake world: how many audit lines exist per action, which pages already went out, what was sent.
function fakeWorld(counts: { reads?: number; proposals?: number }, cooling: string[] = [], env: Record<string, string | undefined> = {}) {
  const sent: string[] = [];
  const claimed: { action: string; rows: number }[] = [];
  const released: string[] = [];
  const state = { sendWorks: true };
  const deps: AlertDeps = {
    countSince: async (actions) => (actions.includes("read-week") ? counts.reads ?? 0 : counts.proposals ?? 0),
    claim: async (action, rows) => {
      if (cooling.includes(action)) return null;
      claimed.push({ action, rows });
      return `id-${claimed.length}`;
    },
    release: async (id) => void released.push(id),
    sendMessage: async (text) => {
      if (state.sendWorks) sent.push(text);
      return state.sendWorks;
    },
    appUrl: () => "https://course-4-capstone.vercel.app",
    env,
  };
  return { deps, sent, claimed, released, state };
}

test("the thresholds come from the settings, with the defaults when a setting is missing or unusable", () => {
  assert.equal(thresholdFor("reads", {}), ALERTS.reads.fallback);
  assert.equal(thresholdFor("proposals", {}), ALERTS.proposals.fallback);
  assert.equal(thresholdFor("reads", { ALERT_READS_PER_HOUR: "1" }), 1);
  assert.equal(thresholdFor("proposals", { ALERT_PROPOSALS_PER_10_MIN: "25" }), 25);
  for (const bad of ["0", "-3", "abc", "2.5", "99999", " "]) {
    assert.equal(thresholdFor("reads", { ALERT_READS_PER_HOUR: bad }), ALERTS.reads.fallback, bad);
  }
});

test("reads below the threshold send no page, and reaching it sends one", async () => {
  const quiet = fakeWorld({ reads: 5 });
  await checkAfterRead("2026-11-17", 0, quiet.deps);
  assert.deepEqual(quiet.sent, []);
  const loud = fakeWorld({ reads: 6 });
  await checkAfterRead("2026-11-17", 0, loud.deps);
  assert.equal(loud.sent.length, 1);
  assert.ok(loud.sent[0].startsWith("ALERT: 6 reads"));
  assert.deepEqual(loud.claimed, [{ action: "page-reads", rows: 6 }]);
});

test("lowering the setting to 1 pages on the first read (how the forced page is made)", async () => {
  const world = fakeWorld({ reads: 1 }, [], { ALERT_READS_PER_HOUR: "1" });
  await checkAfterRead("2026-11-17", 0, world.deps);
  assert.equal(world.sent.length, 1);
  assert.match(world.sent[0], /threshold 1/);
});

test("proposal attempts page at their own threshold", async () => {
  const quiet = fakeWorld({ proposals: 9 });
  await checkAfterProposal(quiet.deps);
  assert.deepEqual(quiet.sent, []);
  const loud = fakeWorld({ proposals: 10 });
  await checkAfterProposal(loud.deps);
  assert.equal(loud.sent.length, 1);
  assert.match(loud.sent[0], /^ALERT: 10 proposal attempts in 10 minutes \(threshold 10\)/);
});

test("a suspicious record pages even when the read count is low", async () => {
  const world = fakeWorld({ reads: 1 });
  await checkAfterRead("2026-11-17", 1, world.deps);
  assert.equal(world.sent.length, 1);
  assert.match(world.sent[0], /1 suspicious record flagged in the week of 2026-11-17/);
  assert.deepEqual(world.claimed, [{ action: "page-suspicious", rows: 1 }]);
});

test("each kind of alarm has its own cooldown: one cooling down never silences another", async () => {
  const world = fakeWorld({ reads: 9 }, ["page-reads"]);
  await checkAfterRead("2026-11-17", 1, world.deps);
  assert.equal(world.sent.length, 1, "reads is cooling down, suspicious still pages");
  assert.match(world.sent[0], /suspicious/);
  const other = fakeWorld({ reads: 9 }, ["page-suspicious"]);
  await checkAfterRead("2026-11-17", 1, other.deps);
  assert.equal(other.sent.length, 1);
  assert.match(other.sent[0], /reads of the week/);
  assert.equal(new Set(["reads", "proposals", "suspicious"].map((k) => pageAction(k as "reads"))).size, 3, "three different audit labels");
});

test("a page that Discord didn't take gives its cooldown back, so the next run tries again", async () => {
  const world = fakeWorld({ reads: 9 });
  world.state.sendWorks = false;
  await checkAfterRead("2026-11-17", 0, world.deps);
  assert.deepEqual(world.sent, []);
  assert.deepEqual(world.released, ["id-1"]);
});

test("a broken check never throws into the worker's reply", async () => {
  const world = fakeWorld({ reads: 9 });
  world.deps.countSince = async () => {
    throw new Error("connection refused for user neondb_owner at ep-secret-host");
  };
  await checkAfterRead("2026-11-17", 1, world.deps);
  await checkAfterProposal(world.deps);
  assert.deepEqual(world.sent, []);
});

test("one is written as a singular, and more as a plural", () => {
  assert.match(readsMessage(1, 1, null), /^ALERT: 1 read of the week in 60 minutes \(threshold 1\)/);
  assert.match(readsMessage(2, 1, null), /^ALERT: 2 reads of the week/);
  assert.match(proposalsMessage(1, 1, null), /^ALERT: 1 proposal attempt in 10 minutes/);
  assert.match(proposalsMessage(10, 10, null), /^ALERT: 10 proposal attempts in/);
});

test("the messages carry counts, a week and the link, and nothing a record could hold", () => {
  const all = [readsMessage(7, 6, "https://x.test/admin/status"), proposalsMessage(12, 10, null), suspiciousMessage(2, "2026-11-17", null)];
  for (const text of all) {
    assert.ok(text.startsWith("ALERT:"), text);
    assert.ok(text.length < 300, "short");
    assert.ok(!/c-\d|\$|name|note/i.test(text.replace("The text was withheld", "")), `no client code, price or note: ${text}`);
  }
  assert.ok(all[0].endsWith("Status page: https://x.test/admin/status"));
  assert.ok(!all[1].includes("Status page"), "no link when the address isn't usable");
});
