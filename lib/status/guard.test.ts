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
const READS = ["searchLogs(", "recentAudit(", "recordsSummary(", "pendingProposals(", "needsYou(", "clientFlagsList(", "lastRun(", "recentDeliveries(", "readSwitch(", "noteQueue(", "deliveryCounts("];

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

test("the decide route checks the sign-in first, then the origin, before it reads or changes anything", () => {
  const source = readFileSync("app/api/admin/decide/route.ts", "utf8");
  const signIn = source.indexOf("if (!(await isSignedIn())) throw new ApiError(401");
  assert.ok(signIn >= 0, "the route must refuse without the sign-in (401)");
  for (const later of ["sameOrigin(request)", "request.json(", "decideProposal(", "recordTouch("]) {
    const at = source.indexOf(later);
    assert.ok(at > signIn, `the sign-in check must come before ${later}`);
  }
  assert.ok(!/export const (GET|PUT|PATCH|DELETE)\b/.test(source), "the route answers POST only");
});

test("the worker's door has no way to approve or decide anything", () => {
  const door = readFileSync("lib/mcp/door.ts", "utf8");
  assert.ok(!/decide|approve|reject/i.test(door.replace(/\/\/.*$/gm, "")), "no approve or decide code in the door");
  assert.ok(!/registerTool\(\s*"(approve|decide|reject)/.test(door), "no approve ability registered");
});

test("the decide route sends the confirmation only after the replay and refusal paths have returned", () => {
  const source = readFileSync("app/api/admin/decide/route.ts", "utf8");
  const replay = source.indexOf('result.kind === "replay"');
  const handled = source.indexOf('result.kind === "handled"');
  const send = source.indexOf("sendDiscordMessage(confirmationMessage");
  assert.ok(replay >= 0 && handled >= 0 && send >= 0, "the three paths exist");
  assert.ok(send > replay && send > handled, "the message is sent only for a new decision");
  assert.equal(source.split("sendDiscordMessage(").length - 1, 1, "exactly one place sends a message");
});

test("the deliver route checks the sign-in first, then the origin, before it reads or changes anything", () => {
  const source = readFileSync("app/api/admin/deliver/route.ts", "utf8");
  const signIn = source.indexOf("if (!(await isSignedIn())) throw new ApiError(401");
  assert.ok(signIn >= 0, "the route must refuse without the sign-in (401)");
  for (const later of ["sameOrigin(request)", "request.json(", "makeDelivery(", "revokeDelivery(", "recordTouch("]) {
    const at = source.indexOf(later);
    assert.ok(at > signIn, `the sign-in check must come before ${later}`);
  }
  assert.ok(!/export const (GET|PUT|PATCH|DELETE)\b/.test(source), "the route answers POST only");
});

test("a delivery is a dry run: the deliver route posts nothing to Discord, and never logs the link or its key", () => {
  const source = readFileSync("app/api/admin/deliver/route.ts", "utf8");
  const code = source.replace(/\/\/.*$/gm, "");
  assert.ok(!/discord/i.test(code), "no Discord code in the deliver route");
  assert.ok(code.includes('status: "sent (dry run)"'), "the log line says sent (dry run)");
  // The log calls name the delivery's ID, never the link or the key.
  for (const call of code.match(/log\.\w+\([\s\S]*?\);/g) ?? []) {
    assert.ok(!/\b(link|token)\b/.test(call), `a log line must not carry the link or key: ${call.slice(0, 60)}`);
  }
});

test("the worker's door has no way to make or open a delivery", () => {
  const door = readFileSync("lib/mcp/door.ts", "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/deliver/i.test(door), "no delivery code in the door");
});

test("Ben's page reads nothing on the server, and sends the link's key only in a request body", () => {
  const page = readFileSync("app/d/page.tsx", "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/lib\/delivery\/store|getDb|getSql|openDelivery/.test(page), "the page itself reads nothing");
  const view = readFileSync("components/DeliveryView.tsx", "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(view.includes("window.location.hash"), "the key is read from after the #");
  assert.ok(view.includes('fetch("/api/delivery/open"'), "it asks one fixed address, with no key in it");
  assert.ok(view.includes("body: JSON.stringify({ token })"), "the key travels in the body");
  assert.ok(!/dangerouslySetInnerHTML/.test(view), "nothing is inserted as HTML");
});

test("the open route checks the key's shape before the database, refuses alike, and never logs the key", () => {
  const source = readFileSync("app/api/delivery/open/route.ts", "utf8");
  const code = source.replace(/\/\/.*$/gm, "");
  const shape = code.indexOf("tokenInput.strict().safeParse(");
  const lookup = code.indexOf("openDelivery(parsed.data.token)");
  assert.ok(shape >= 0 && lookup > shape, "the shape check comes before the lookup");
  assert.ok(code.includes('enforceRateLimit("delivery_refused_ip"'), "refused links count toward the limit");
  assert.equal((code.match(/throw new ApiError\(404/g) ?? []).length, 1, "one 404 for every refused link");
  assert.ok(!/export const (GET|PUT|PATCH|DELETE)\b/.test(code), "the route answers POST only");
  for (const call of code.match(/log\.\w+\([\s\S]*?\);/g) ?? []) {
    assert.ok(!/token/.test(call), `a log line must not carry the key: ${call.slice(0, 60)}`);
  }
});

test("the open route decides what a load was BEFORE it writes the line, and never logs the user agent", () => {
  const source = readFileSync("app/api/delivery/open/route.ts", "utf8");
  const code = source.replace(/\/\/.*$/gm, "");
  const decide = code.indexOf("classifyOpen(");
  const audit = code.indexOf("recordTouch(");
  const logged = code.indexOf("log.info(line.event");
  assert.ok(decide >= 0 && audit > decide && logged > decide, "the load is classified before any line is written");
  assert.equal((code.match(/recordTouch\(/g) ?? []).length, 1, "exactly one line is written per load");
  for (const call of code.match(/log\.\w+\([\s\S]*?\);/g) ?? []) {
    assert.ok(!/user-agent|userAgent/i.test(call), `a log line must not carry the user agent: ${call.slice(0, 60)}`);
  }
});

test("the answer route checks, in order: the site, the key's shape, the answer's shape, the delivery, the previewer, then saves", () => {
  const source = readFileSync("app/api/delivery/answer/route.ts", "utf8");
  const code = source.replace(/\/\/.*$/gm, "");
  const steps = ["sameOrigin(request)", "tokenInput.safeParse(", "answerInput.safeParse(", "openDelivery(parsed.data.token)", "classifyOpen(", "saveAnswer(", "recordTouch("].map((step) => code.indexOf(step));
  assert.ok(steps.every((at) => at >= 0), "every step is there");
  assert.deepEqual([...steps].sort((a, b) => a - b), steps, "and they run in that order");
  assert.ok(!/export const (GET|PUT|PATCH|DELETE)\b/.test(code), "the route answers POST only");
  for (const call of code.match(/log\.\w+\([\s\S]*?\);/g) ?? []) {
    assert.ok(!/token|note:\s*parsed|\.note|user-agent|userAgent/i.test(call.replace('note: parsed.data.answer === "fix" ? "queued" : "none"', "")), `a log line must not carry the key, the note or the user agent: ${call.slice(0, 70)}`);
  }
});

test("an answer changes no record and approves nothing: the answer code never touches appointments, proposals, flags or the stop switch", () => {
  for (const file of ["app/api/delivery/answer/route.ts", "lib/delivery/answers.ts"]) {
    // The only allowed mention of "decide" is the import of sameOrigin (the "came from this site" check),
    // which happens to live in lib/status/decide.ts. It decides nothing.
    const code = readFileSync(file, "utf8").replace(/\/\/.*$/gm, "").replace('import { sameOrigin } from "@/lib/status/decide";', "");
    assert.ok(!/appointments|proposals|clientFlags|settings|decide|approve/i.test(code), `${file} must not reach a record, a flag or an approval`);
  }
});

test("the worker's door can't reach Ben's answers or notes", () => {
  for (const file of ["lib/mcp/door.ts", "lib/mcp/tools.ts", "app/api/mcp/route.ts", "lib/digest/week.ts", "lib/digest/proposal-save.ts", "lib/digest/proposal.ts", "lib/digest/batch.ts"]) {
    const code = readFileSync(file, "utf8").replace(/\/\/.*$/gm, "");
    assert.ok(!/deliveryAnswers|delivery_answers|lib\/delivery\/(answers|notes)/.test(code), `${file} must not read the answers table`);
  }
});

test("the notice to Discord and the logs never carry a note: they are given none", () => {
  const route = readFileSync("app/api/delivery/answer/route.ts", "utf8").replace(/\/\/.*$/gm, "");
  const send = route.match(/sendDiscordMessage\([\s\S]*?\)\);/)?.[0] ?? "";
  assert.ok(send.includes("answerNotice(") && !/note|token/i.test(send), "the message is built by answerNotice from the number and the button only");
  const done = readFileSync("app/api/admin/note-done/route.ts", "utf8").replace(/\/\/.*$/gm, "");
  for (const call of done.match(/log\.\w+\([\s\S]*?\);/g) ?? []) assert.ok(!/note:|\.note\b/.test(call), "the Done route logs IDs only");
  assert.ok(done.indexOf("isSignedIn()") < done.indexOf("sameOrigin(") && done.indexOf("sameOrigin(") < done.indexOf("noteDoneInput.safeParse(") && done.indexOf("noteDoneInput.safeParse(") < done.indexOf("markNoteDone("), "sign-in, origin, input, then the change");
});

test("Ben's page never shows the builder's header or its Sign in link", () => {
  // The header may not be in the root layout, which every page (Ben's included) sits under...
  const root = readFileSync("app/layout.tsx", "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!root.includes("SiteHeader"), "the root layout must not render the header");
  // ...and nothing under Ben's page, or the component that draws it, may bring it back.
  for (const file of ["app/d/page.tsx", "components/DeliveryView.tsx", "components/DeliveryAnswer.tsx"]) {
    const code = readFileSync(file, "utf8").replace(/\/\/.*$/gm, "");
    assert.ok(!/SiteHeader|NavMenu|href="\/login"/.test(code), `${file} must not show the header or a sign-in link`);
  }
  assert.equal(readdirSync("app/d").filter((name) => name.startsWith("layout")).length, 0, "Ben's page has no layout of its own that could add one");
  // The pages that are mine still have it.
  for (const file of ["app/admin/status/page.tsx", "app/admin/logs/page.tsx", "app/login/layout.tsx", "app/page.tsx", "app/unauthorized.tsx"]) {
    assert.ok(readFileSync(file, "utf8").includes("<SiteHeader />"), `${file} keeps the header`);
  }
});

test("the how-it-works picture is a plain image: no script or link inside it, and shown on Ben's page only as an <img>", () => {
  const svg = readFileSync("public/how-it-works.svg", "utf8");
  assert.ok(svg.startsWith("<svg"), "it is an SVG file");
  assert.ok(!/<script|<foreignObject|<image|<a[ >]|href=|xlink:|url\(|on\w+=/i.test(svg), "no script, link, outside image or event handler in the picture");
  assert.ok(svg.includes("Sketch drawn with AI (Claude), checked by Doc."), "it carries its label: a machine made it, which one, and who checked");
  // The label must stay readable when the 600-pixel picture is shrunk onto a phone: at least 16 pixels tall.
  const labelSize = Number(/font-size="(\d+)"[^>]*>Sketch drawn with AI/.exec(svg)?.[1] ?? 0);
  assert.ok(labelSize >= 16, `the label must be at least 16 pixels tall, it is ${labelSize}`);
  const view = readFileSync("components/DeliveryView.tsx", "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(/<img[^>]*src="\/how-it-works\.svg"/.test(view), "Ben's page shows it with an image tag");
  assert.ok(!/dangerouslySetInnerHTML/.test(view), "and never inserts it as code");
});

test("the stop switch route checks the sign-in first, then the origin, and posts to Discord only for a real change", () => {
  const source = readFileSync("app/api/admin/stop-switch/route.ts", "utf8");
  const signIn = source.indexOf("if (!(await isSignedIn())) throw new ApiError(401");
  assert.ok(signIn >= 0, "the route must refuse without the sign-in (401)");
  for (const later of ["sameOrigin(request)", "request.json(", "setSwitch(", "recordTouch("]) {
    assert.ok(source.indexOf(later) > signIn, `the sign-in check must come before ${later}`);
  }
  assert.ok(!/export const (GET|PUT|PATCH|DELETE)\b/.test(source), "the route answers POST only");
  const unchanged = source.indexOf("if (!changed)");
  const send = source.indexOf("sendDiscordMessage(switchMessage");
  assert.ok(unchanged >= 0 && send > unchanged, "the notice is sent only after the unchanged path has returned");
  assert.equal(source.split("sendDiscordMessage(").length - 1, 1, "exactly one place sends a message");
});

test("the door still checks the stop switch first, before it saves any proposal", () => {
  const save = readFileSync("lib/digest/proposal-save.ts", "utf8");
  const check = save.indexOf('if (!switchRow || switchRow.paused) return { ok: false, reason: "paused" };');
  const insert = save.indexOf("insertProposal(input)");
  assert.ok(check >= 0 && insert > check, "the paused check comes before the insert");
  assert.ok(!/stop-switch|setSwitch/.test(readFileSync("lib/mcp/door.ts", "utf8")), "the door can't flip the switch");
});
