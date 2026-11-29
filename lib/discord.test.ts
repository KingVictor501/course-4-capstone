// lib/discord.test.ts
// WHAT IT'S FOR: checks lib/discord.ts with a fake "fetch", so no real message is ever sent:
// the body Discord gets, the limit on length, and that a failure is logged without the webhook
// address or the message text. Run with `npm test`.
// WHY THE NAME: tests for lib/discord.ts.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { DISCORD_MAX_CHARS, sendDiscordMessage, type DiscordDeps } from "./discord";
import { drainPendingLogs } from "./logger";

// A made-up address in the right shape. Not a real webhook.
const FAKE_URL = "https://discord.com/api/webhooks/123456789/FAKE-TOKEN-abcdef";

// Keep the logger's printing out of the test output.
const realStdoutWrite = process.stdout.write.bind(process.stdout);
beforeEach(() => {
  process.stdout.write = (() => true) as typeof process.stdout.write;
  drainPendingLogs();
});
afterEach(() => {
  process.stdout.write = realStdoutWrite;
});

// A fake fetch that remembers what it was asked to send.
function fakeFetch(answer: () => Response | Promise<Response>): { deps: DiscordDeps; calls: { url: string; init: RequestInit }[] } {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer();
  }) as unknown as typeof fetch;
  return { deps: { fetch: fetchFake, webhookUrl: FAKE_URL }, calls };
}

test("a good post sends a JSON body with a content field and pings nobody", async () => {
  const { deps, calls } = fakeFetch(() => new Response(null, { status: 204 }));
  assert.equal(await sendDiscordMessage("Digest test message", deps), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, FAKE_URL);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { content: "Digest test message", allowed_mentions: { parse: [] } });
  assert.equal(drainPendingLogs().length, 0, "a success writes no failure line");
});

test("text over Discord's limit is cut to fit", async () => {
  const { deps, calls } = fakeFetch(() => new Response(null, { status: 204 }));
  await sendDiscordMessage("x".repeat(DISCORD_MAX_CHARS + 500), deps);
  const sent = JSON.parse(String(calls[0].init.body)) as { content: string };
  assert.equal(sent.content.length, DISCORD_MAX_CHARS);
});

test("a refused post logs that it failed, with the status, and never the address or the text", async () => {
  const { deps } = fakeFetch(() => new Response("nope", { status: 500 }));
  assert.equal(await sendDiscordMessage("c-002 should leave a deposit", deps), false);
  const lines = drainPendingLogs();
  assert.equal(lines.length, 1);
  assert.equal(lines[0].event, "discord_post_failed");
  assert.equal(lines[0].details.status, 500);
  const printed = JSON.stringify(lines);
  assert.ok(!printed.includes("FAKE-TOKEN"), "no token");
  assert.ok(!printed.includes("discord.com/api"), "no address");
  assert.ok(!printed.includes("c-002"), "no message text");
});

test("a rate-limited post (429) logs how long Discord said to wait", async () => {
  const { deps } = fakeFetch(() => new Response("{}", { status: 429, headers: { "retry-after": "3" } }));
  assert.equal(await sendDiscordMessage("hello", deps), false);
  const [line] = drainPendingLogs();
  assert.equal(line.details.status, 429);
  assert.equal(line.details.retryAfterSec, 3);
});

test("a network error whose own message contains the address is logged by kind only", async () => {
  const { deps } = fakeFetch(() => {
    throw new TypeError(`fetch failed for ${FAKE_URL}`);
  });
  assert.equal(await sendDiscordMessage("hello", deps), false);
  const lines = drainPendingLogs();
  assert.equal(lines[0].details.reason, "network");
  assert.equal(lines[0].details.kind, "TypeError");
  assert.ok(!JSON.stringify(lines).includes("FAKE-TOKEN"));
});

test("a missing setting, a wrong address and an empty message are refused before anything is sent", async () => {
  const { deps, calls } = fakeFetch(() => new Response(null, { status: 204 }));
  assert.equal(await sendDiscordMessage("hello", { ...deps, webhookUrl: undefined }), false);
  assert.equal(await sendDiscordMessage("hello", { ...deps, webhookUrl: "https://example.com/hook" }), false);
  assert.equal(await sendDiscordMessage("   ", deps), false);
  assert.equal(calls.length, 0, "nothing was sent");
  assert.deepEqual(drainPendingLogs().map((l) => l.details.reason), ["not_configured", "bad_webhook_address", "empty_message"]);
});
