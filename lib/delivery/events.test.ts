// lib/delivery/events.test.ts
// WHAT IT'S FOR: checks the rules for classifying a page load (lib/delivery/events.ts): known
// previewers are told apart from real browsers, my signed-in visit is told apart from Ben's, and
// each kind writes its own differently-named line. Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/events.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { toAuditRow } from "../audit";
import { classifyOpen, countsLine, deliveryName, isKnownPreviewer, OPEN_LINES } from "./events";

const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

test("a delivery's number reads D-001, D-012, D-123", () => {
  assert.equal(deliveryName(1), "D-001");
  assert.equal(deliveryName(12), "D-012");
  assert.equal(deliveryName(123), "D-123");
});

test("known previewers are recognised, real browsers are not", () => {
  const previewers = [
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Twitterbot/1.0",
    "WhatsApp/2.23.20 A",
    "TelegramBot (like TwitterBot)",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
    "SkypeUriPreview Preview/0.5",
    "SomeNewCrawler/1.0 (a crawler)",
  ];
  for (const ua of previewers) assert.equal(isKnownPreviewer(ua), true, ua);
  for (const ua of [SAFARI, CHROME, IPHONE, "", null]) assert.equal(isKnownPreviewer(ua), false, String(ua));
});

test("a load is a preview, my own view, or Ben's open, in that order of priority", () => {
  assert.equal(classifyOpen({ userAgent: "Slackbot-LinkExpanding 1.0", signedIn: false }), "preview");
  assert.equal(classifyOpen({ userAgent: "Slackbot-LinkExpanding 1.0", signedIn: true }), "preview");
  assert.equal(classifyOpen({ userAgent: SAFARI, signedIn: true }), "builder");
  assert.equal(classifyOpen({ userAgent: SAFARI, signedIn: false }), "recipient");
  assert.equal(classifyOpen({ userAgent: null, signedIn: false }), "recipient");
});

test("each kind writes its own line, and only Ben's is called opened", () => {
  assert.equal(OPEN_LINES.recipient.action, "delivery-opened");
  assert.equal(OPEN_LINES.preview.action, "delivery-preview-ignored");
  assert.equal(OPEN_LINES.builder.action, "delivery-viewed-by-builder");
  assert.equal(new Set(Object.values(OPEN_LINES).map((l) => l.action)).size, 3);
  assert.equal(new Set(Object.values(OPEN_LINES).map((l) => l.event)).size, 3);
  // Every label passes the audit table's shape check, so the line really gets written.
  const id = "83cfbee8-3aa5-4036-a10b-3b6fc12b9d1c";
  for (const line of Object.values(OPEN_LINES)) assert.notEqual(toAuditRow({ actor: line.actor, action: line.action, recordId: id }), null, line.action);
});

test("the count line says deliveries, not lines, and shows the test count only when there is one", () => {
  assert.equal(countsLine({ sent: 4, opened: 2, acted: 1, total: 6, tests: 0 }), "Sent 4 · Opened 2 · Acted 1 (of 6 deliveries)");
  assert.equal(countsLine({ sent: 1, opened: 0, acted: 0, total: 1, tests: 1 }), "Sent 1 · Opened 0 · Acted 0 (of 1 delivery, 1 marked test)");
});
