// lib/status/guard.test.ts
// WHAT IT'S FOR: a safety net for the status pages. It reads the source of every page under
// app/admin and checks that each one (1) checks the sign-in and answers 401 when it's missing, and
// (2) does that BEFORE any database read. A new admin page that forgets the check fails here.
// Run with `npm test`.
// WHY THE NAME: guards the pages behind the sign-in.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Every page.tsx under a folder, however deep.
function pagesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pagesUnder(path);
    return name === "page.tsx" ? [path] : [];
  });
}

// The functions that read the database for the status pages.
const READS = ["searchLogs(", "recentAudit(", "recordsSummary("];

test("there are admin pages to guard", () => {
  assert.ok(pagesUnder("app/admin").length >= 2);
});

test("every admin page checks the sign-in, answers 401, and does it before any read", () => {
  for (const file of pagesUnder("app/admin")) {
    const source = readFileSync(file, "utf8");
    const check = source.indexOf("if (!(await isSignedIn())) unauthorized();");
    assert.ok(check >= 0, `${file} must call isSignedIn() and unauthorized()`);
    for (const read of READS) {
      const at = source.indexOf(read);
      if (at >= 0) assert.ok(check < at, `${file}: the sign-in check must come before ${read}`);
    }
  }
});

test("nothing under app/admin reads data in a place that skips the check (no route handlers or layouts)", () => {
  const others = readdirSync("app/admin", { recursive: true, encoding: "utf8" }).filter((f) => /(^|\/)(route|layout)\.tsx?$/.test(f));
  assert.deepEqual(others, []);
});
