// lib/delivery/disclosure.ts
// WHAT IT'S FOR: the one line at the top of Ben's page that says who made the review and what the
// worker can and can't do. It answers five questions for Ben:
//   who made it       an AI worker, reviewed by the builder before it reached him
//   what it looked at the week's appointments shown on the page, and nothing else
//   what it can't do  change anything without the builder's approval, and his answer below changes nothing on its own
//   how to say no     tap Fix this below and say what should change
//   how to reach me   reply to the Discord message the link came in (no phone, email or link here)
// The builder's first name comes from ONE setting, BUILDER_NAME, never typed into the page. If the
// setting is missing or isn't a plain first name, the line says "the builder" instead, so the page
// never shows something odd. The line holds no record contents, nothing marked test, and no key or link.
// WHO USES IT: app/api/delivery/open/route.ts (builds the line) and components/DeliveryView.tsx
// (shows it). Tested by lib/delivery/disclosure.test.ts.
// WHY THE NAME: the page's disclosure; ".ts" = no screen code.

import { z } from "zod";

// A plain first name: letters, with spaces, hyphens or apostrophes inside it, up to 30 characters.
// Anything else (digits, symbols, a link, an email) is not accepted as a name.
const firstName = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .regex(/^[A-Za-z][A-Za-z '’-]*$/);

// Reads the BUILDER_NAME setting. Returns the first name, or null if it's missing or not a plain name.
export function builderNameFrom(setting: string | undefined): string | null {
  const parsed = firstName.safeParse(setting);
  return parsed.success ? parsed.data : null;
}

// The line itself, written to Ben ("you" is Ben). With no valid name it says "the builder".
export function disclosureLine(name: string | null): string {
  const who = name ?? "the builder";
  return (
    `Prepared by an AI worker and reviewed by ${who} before it reached you. ` +
    `The worker looked at Fade Factory's appointments for the week shown here, and nothing else. ` +
    `It can't change anything without ${who}'s approval, and your answer below changes nothing on its own. ` +
    `To say no or ask for a change, tap Fix this below. ` +
    `To reach ${who}, reply to the Discord message this link came in.`
  );
}
