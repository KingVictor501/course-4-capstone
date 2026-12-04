// lib/delivery/token.test.ts
// WHAT IT'S FOR: checks the private link's rules (lib/delivery/token.ts): the key's shape, its
// fingerprint, the input check, where the key sits in the link, the expiry, and when a delivery may open.
// Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/token.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { DELIVERY_DAYS, deliveryLink, expiresAt, isOpenable, newToken, TOKEN_LENGTH, tokenHash, tokenInput } from "./token";

test("a new key is 43 link-safe characters, passes the input check, and is different every time", () => {
  const keys = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const key = newToken();
    assert.equal(key.length, TOKEN_LENGTH);
    assert.equal(tokenInput.safeParse({ token: key }).success, true);
    keys.add(key);
  }
  assert.equal(keys.size, 200);
});

test("the fingerprint is 64 hex characters (the only shape the database accepts) and never the key itself", () => {
  const key = newToken();
  const hash = tokenHash(key);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hash, key);
  assert.equal(tokenHash(key), hash, "the same key always gives the same fingerprint");
  assert.notEqual(tokenHash(newToken()), hash);
});

test("the input check refuses anything that isn't a key's shape", () => {
  const good = newToken();
  for (const bad of ["", good.slice(1), `${good}A`, `${good.slice(0, 42)}=`, `${good.slice(0, 42)}/`, `${good.slice(0, 42)} `, "x".repeat(500)]) {
    assert.equal(tokenInput.safeParse({ token: bad }).success, false, JSON.stringify(bad));
  }
  assert.equal(tokenInput.safeParse({}).success, false);
  assert.equal(tokenInput.safeParse({ token: 12345 }).success, false);
  assert.equal(tokenInput.safeParse(null).success, false);
});

test("the key rides after the # in the link, never in the path or a query", () => {
  const key = newToken();
  const link = deliveryLink("https://course-4-capstone.vercel.app", key);
  assert.equal(link, `https://course-4-capstone.vercel.app/d#${key}`);
  const url = new URL(link ?? "");
  assert.equal(url.pathname, "/d");
  assert.equal(url.search, "");
  assert.equal(url.hash, `#${key}`);
});

test("no link is made from a missing or unsafe site address", () => {
  const key = newToken();
  for (const bad of [undefined, "", "not a url", "http://example.com", "https://user:pass@example.com"]) {
    assert.equal(deliveryLink(bad, key), null, String(bad));
  }
  // A path or query on the setting is cut back to the bare address.
  assert.equal(deliveryLink("https://example.com/admin?x=1", key), `https://example.com/d#${key}`);
});

test(`a link expires ${DELIVERY_DAYS} days after it was made`, () => {
  const now = new Date("2026-12-04T12:00:00Z");
  assert.equal(expiresAt(now).toISOString(), "2027-03-04T12:00:00.000Z");
});

test("a delivery opens only when it's marked sample or recipient, before its expiry, and not revoked", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const later = new Date("2027-01-01T00:00:00Z");
  assert.equal(isOpenable({ mark: "sample", expiresAt: later, revokedAt: null }, now), true);
  assert.equal(isOpenable({ mark: "recipient", expiresAt: later, revokedAt: null }, now), true);
  assert.equal(isOpenable({ mark: "test", expiresAt: later, revokedAt: null }, now), false, "a test delivery never opens");
  assert.equal(isOpenable({ mark: "", expiresAt: later, revokedAt: null }, now), false);
  assert.equal(isOpenable({ mark: "sample", expiresAt: now, revokedAt: null }, now), false, "expired at that very moment");
  assert.equal(isOpenable({ mark: "sample", expiresAt: later, revokedAt: now }, now), false, "revoked");
});
