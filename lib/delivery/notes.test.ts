// lib/delivery/notes.test.ts
// WHAT IT'S FOR: checks what the Done button may send (lib/delivery/notes.ts): one note's ID and
// nothing else. Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/notes.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { noteDoneInput } from "./notes";

test("Done takes one real ID and nothing else", () => {
  const id = "5f0b8d2e-4b1a-4c3d-9e8f-0a1b2c3d4e5f";
  assert.equal(noteDoneInput.safeParse({ id }).success, true);
  for (const bad of [{}, { id: "nope" }, { id, extra: 1 }, { id: 5 }, null, id, []]) {
    assert.equal(noteDoneInput.safeParse(bad).success, false, JSON.stringify(bad));
  }
});
