// lib/delivery/disclosure.test.ts
// WHAT IT'S FOR: checks the disclosure line (lib/delivery/disclosure.ts): that the name comes only
// from a plain first name, that the line answers its four questions, and that it carries no
// contact details, link or record contents. Run with `npm test`.
// WHY THE NAME: tests for lib/delivery/disclosure.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { builderNameFrom, disclosureLine } from "./disclosure";

test("only a plain first name is accepted from the setting", () => {
  assert.equal(builderNameFrom("Victor"), "Victor");
  assert.equal(builderNameFrom("  Mary-Anne "), "Mary-Anne");
  assert.equal(builderNameFrom("D'Arcy"), "D'Arcy");
  for (const bad of [undefined, "", "   ", "Bob <script>", "v@example.com", "https://x.test", "Vic 3", "x".repeat(31), "12345", "-Bob"]) {
    assert.equal(builderNameFrom(bad), null, String(bad));
  }
});

test("the line names the builder and answers who made it, what it looked at, what it can't do, how to say no, and how to reach them", () => {
  const line = disclosureLine("Victor");
  assert.match(line, /^Prepared by an AI worker and reviewed by Victor before it reached you\./);
  assert.match(line, /looked at Fade Factory's appointments for the week shown here, and nothing else/);
  assert.match(line, /can't change anything without Victor's approval, and your answer below changes nothing on its own\./);
  assert.match(line, /To say no or ask for a change, tap Fix this below\./);
  assert.match(line, /To reach Victor, reply to the Discord message this link came in\.$/);
});

test("with no valid name the line says 'the builder', and never leaves a blank or 'null'", () => {
  const line = disclosureLine(null);
  assert.match(line, /reviewed by the builder before/);
  assert.match(line, /without the builder's approval/);
  assert.equal(/null|undefined|\s{2,}/.test(line), false);
});

test("the line holds no link, email, phone number or key, and names only the one button that says no", () => {
  const line = disclosureLine("Victor");
  assert.equal(/https?:|www\.|@|#|\d/.test(line), false, "no link, email or digits");
  assert.match(line, /Fix this/);
  assert.equal(/looks right/i.test(line), false, "the line points to Fix this only; the page shows both buttons");
});
