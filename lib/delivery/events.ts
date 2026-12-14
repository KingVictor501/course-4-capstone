// lib/delivery/events.ts
// WHAT IT'S FOR: the small rules behind the lines written when Ben's page loads:
//   deliveryName      a delivery's number as it reads in the log: seq 3 -> "D-003"
//   isKnownPreviewer  is this load a link previewer (Slack, Discord, iMessage, a search engine...)?
//                     It goes by the browser's self-description (user agent) against a FIXED list of
//                     known previewers, so an unknown one would still count as an open. That is an
//                     honest limit, written down in README.md.
//   classifyOpen      decides what a load was, BEFORE any line is written:
//                       preview    a known previewer             -> delivery-preview-ignored
//                       builder    my own browser, signed in     -> delivery-viewed-by-builder
//                       recipient  anyone else (Ben)             -> delivery-opened
//   OPEN_LINES        for each kind: who the audit line says did it, its label, and its log event name
// A previewer or my own visit is never written as an "opened" line, so the Opened count means Ben.
// The user agent is read here and thrown away: it is never logged or stored.
// WHO USES IT: app/api/delivery/open/route.ts. Tested by lib/delivery/events.test.ts.
// WHY THE NAME: the events of a delivery's life; ".ts" = no screen code.

import type { AuditActor } from "../audit";

// A delivery's number as it reads in the log, e.g. 3 -> "D-003".
export function deliveryName(seq: number): string {
  return `D-${String(seq).padStart(3, "0")}`;
}

// Known link previewers and crawlers, by the name they put in their user agent. Case doesn't matter.
const PREVIEWERS =
  /slackbot|slack-imgproxy|discordbot|facebookexternalhit|facebot|twitterbot|whatsapp|telegrambot|linkedinbot|googlebot|google-inspectiontool|bingbot|bingpreview|applebot|skypeuripreview|embedly|pinterestbot|redditbot|vkshare|mastodon|iframely|(^|[^a-z])(bot|crawler|spider)([^a-z]|$)|preview/i;

// True when the user agent belongs to a known previewer. A missing user agent is not a previewer.
export function isKnownPreviewer(userAgent: string | null): boolean {
  return userAgent !== null && PREVIEWERS.test(userAgent);
}

export type OpenKind = "preview" | "builder" | "recipient";

// What a page load was. A previewer wins over everything (it can't be signed in anyway); then my
// own signed-in browser; anything else is the recipient.
export function classifyOpen(input: { userAgent: string | null; signedIn: boolean }): OpenKind {
  if (isKnownPreviewer(input.userAgent)) return "preview";
  return input.signedIn ? "builder" : "recipient";
}

// The line each kind of load writes: its audit actor and label, and its log event.
export const OPEN_LINES: Record<OpenKind, { actor: AuditActor; action: string; event: string }> = {
  preview: { actor: "stranger", action: "delivery-preview-ignored", event: "delivery_preview_ignored" },
  builder: { actor: "builder", action: "delivery-viewed-by-builder", event: "delivery_viewed_by_builder" },
  recipient: { actor: "recipient", action: "delivery-opened", event: "delivery_opened" },
};

// The count line on the status page: Sent, Opened and Acted, each a number of DELIVERIES, then how
// many deliveries there are (and how many of those are my own tests).
export function countsLine(c: { sent: number; opened: number; acted: number; total: number; tests: number }): string {
  const of = c.total === 1 ? "1 delivery" : `${c.total} deliveries`;
  const tests = c.tests > 0 ? `, ${c.tests} marked test` : "";
  return `Sent ${c.sent} · Opened ${c.opened} · Acted ${c.acted} (of ${of}${tests})`;
}
