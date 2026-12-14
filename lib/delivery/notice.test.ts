// lib/delivery/notice.test.ts
// WHAT IT'S FOR: checks the Discord message sent when Ben answers (lib/delivery/notice.ts): it names
// the delivery and the button, says where a note is waiting, and has no way to carry a note or a key.
// Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/notice.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { answerNotice } from "./notice";

test("a fix says a note is waiting and where, and a test says it is a test", () => {
  const text = answerNotice({ seq: 4, test: true, answer: "fix", statusLink: "https://example.com/admin/status" });
  assert.match(text, /D-004/);
  assert.match(text, /a test/);
  assert.match(text, /Fix this/);
  assert.match(text, /Notes from Ben/);
  assert.match(text, /https:\/\/example\.com\/admin\/status/);
});

test("Looks right is short, and a real delivery isn't called a test", () => {
  const text = answerNotice({ seq: 12, test: false, answer: "looks_right", statusLink: "https://example.com/admin/status" });
  assert.match(text, /D-012/);
  assert.doesNotMatch(text, /test/i);
  assert.match(text, /Looks right/);
  assert.doesNotMatch(text, /Notes from Ben/);
});

test("the message never carries a link to the delivery or a key: only the status page address", () => {
  const text = answerNotice({ seq: 1, test: false, answer: "fix", statusLink: null });
  assert.doesNotMatch(text, /\/d#|https?:/);
  assert.equal(answerNotice.length, 1, "it takes one argument, which has no note field");
});
