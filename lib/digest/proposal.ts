// lib/digest/proposal.ts
// WHAT IT'S FOR: the rules for the door's second ability, propose_call, with no database:
//   proposalInput    the input check: a real Tuesday, a client code, a call from the fixed list,
//                    and a short reason made of plain words and numbers
//   appOrigin        turns the APP_URL setting into a safe web address (or nothing)
//   statusLink       the link to the status page. It is the address plus /admin/status and nothing
//                    else, so no key, token or record can ever ride in it
//   approvalMessage  the plain text posted to Discord when a proposal is saved
// WHO USES IT: lib/mcp/door.ts (propose_call), and lib/digest/proposal.test.ts.
// WHY THE NAME: a "proposal" is the worker's suggestion for one client; ".ts" = no screen code.

import { z } from "zod";
import { proposalCall } from "../db/schema";
import { findInjectionRule } from "../injection";
import { weekInput } from "./week";

// The fixed list of calls, read from the database's own list (lib/db/schema.ts) so the two can't drift apart.
export const PROPOSAL_CALLS = proposalCall.enumValues;
export type ProposalCall = (typeof PROPOSAL_CALLS)[number];

// The longest reason we keep. A reason is one line built from counts and dates.
export const MAX_REASON_CHARS = 200;

// The input check, run on the server for every call. The messages never repeat what was sent.
export const proposalInput = z.object({
  weekStart: weekInput.shape.weekStart,
  // A client code like c-002: lowercase letters and numbers joined by dashes.
  clientKey: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use a client code like c-002.").max(32),
  call: z.enum(PROPOSAL_CALLS, "The call must be one of: " + PROPOSAL_CALLS.join(", ") + "."),
  // Plain words, numbers and simple punctuation only, and nothing that reads like instructions.
  reason: z
    .string()
    .trim()
    .min(1, "Give a short reason.")
    .max(MAX_REASON_CHARS, `Keep the reason under ${MAX_REASON_CHARS + 1} characters.`)
    .regex(/^[A-Za-z0-9 ,.;:+/()%-]+$/, "Write the reason with plain words, numbers and simple punctuation, built from counts and dates.")
    .refine((text) => findInjectionRule(text) === null, "A reason is counts and dates only, never instructions."),
});

export type ProposalInput = z.infer<typeof proposalInput>;

// Turns the APP_URL setting into the site's address (like https://course-4-capstone.vercel.app),
// or null when it's missing or unsafe. Only https is accepted (plain http only for my own
// computer), and an address carrying a user name, password, path or query is cut back to the bare
// address, so nothing but the address survives.
export function appOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  if (url.username || url.password) return null;
  return url.origin;
}

// The status page's address, or null if APP_URL isn't usable. Never carries a key.
export function statusLink(raw: string | undefined): string | null {
  const origin = appOrigin(raw);
  return origin ? `${origin}/admin/status` : null;
}

// The approval message for Discord: the week, the client code, the proposed call and a link to
// the status page. Never the reason, a name, a note or anything else from a record.
export function approvalMessage(proposal: Pick<ProposalInput, "weekStart" | "clientKey" | "call">, link: string | null): string {
  const lines = [
    `Digest approval needed: week of ${proposal.weekStart}, client ${proposal.clientKey}, proposed call: ${proposal.call}.`,
    "Nothing is written until you approve it.",
  ];
  if (link) lines.push(`Status page: ${link}`);
  return lines.join("\n");
}
