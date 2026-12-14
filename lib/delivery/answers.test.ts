// lib/delivery/answers.test.ts
// WHAT IT'S FOR: checks what Ben's page may send as an answer (lib/delivery/answers.ts): Looks right
// with no note, Fix this only with words, and nothing else. Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/answers.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { answerInput, NOTE_MAX } from "./answers";
import { newToken } from "./token";

const token = newToken();

test("Looks right is accepted with no note, and Fix this with a note", () => {
  assert.equal(answerInput.safeParse({ token, answer: "looks_right" }).success, true);
  const fix = answerInput.safeParse({ token, answer: "fix", note: "  Marco should be on the watch list.  " });
  assert.equal(fix.success, true);
  assert.equal(fix.success && fix.data.answer === "fix" ? fix.data.note : "", "Marco should be on the watch list.", "the note is trimmed");
});

test("a fix with no words is refused, whatever it's made of", () => {
  for (const note of [undefined, "", "   ", "\n\t "]) {
    assert.equal(answerInput.safeParse({ token, answer: "fix", note }).success, false, JSON.stringify(note));
  }
});

test("Looks right can't carry a note, and nothing extra gets through", () => {
  assert.equal(answerInput.safeParse({ token, answer: "looks_right", note: "hi" }).success, false);
  assert.equal(answerInput.safeParse({ token, answer: "fix", note: "ok", extra: 1 }).success, false);
  for (const bad of [{ token, answer: "approve" }, { token, answer: "LOOKS_RIGHT" }, { answer: "looks_right" }, { token: "short", answer: "looks_right" }, null, "fix", []]) {
    assert.equal(answerInput.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("a note may be up to 500 characters of plain text, not more, and no control characters", () => {
  assert.equal(answerInput.safeParse({ token, answer: "fix", note: "a".repeat(NOTE_MAX) }).success, true);
  assert.equal(answerInput.safeParse({ token, answer: "fix", note: "a".repeat(NOTE_MAX + 1) }).success, false);
  assert.equal(answerInput.safeParse({ token, answer: "fix", note: "line one\nline two" }).success, true);
  assert.equal(answerInput.safeParse({ token, answer: "fix", note: "bad\u0000byte" }).success, false);
  assert.equal(answerInput.safeParse({ token, answer: "fix", note: "bell\u0007" }).success, false);
});
