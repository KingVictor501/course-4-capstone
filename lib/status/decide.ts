// lib/status/decide.ts
// WHAT IT'S FOR: the rules and the one database write behind the Pending section's Approve and
// Reject buttons:
//   decideInput    what the buttons may send: a proposal ID and "approve" or "reject", nothing else
//   sameOrigin     true only when the request came from this site's own page (a second lock after
//                  the sign-in, so another website can't make a signed-in browser press the button)
//   decideProposal marks ONE still-pending proposal as approved or turned down, once
// Deciding only records the decision. It does not write a deposit flag or touch any appointment.
// WHO USES IT: app/api/admin/decide/route.ts, and lib/status/decide.test.ts.
// WHY THE NAME: the builder "decides" a proposal; ".ts" = no screen code.

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { proposals } from "../db/schema";

// The buttons send exactly these two fields. Anything extra is refused.
export const decideInput = z.object({ id: z.uuid(), decision: z.enum(["approve", "reject"]) }).strict();

export type DecideInput = z.infer<typeof decideInput>;

// True when the browser says the request came from this same site. A browser always adds an
// "Origin" header to a POST; one that is missing or points elsewhere is refused.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

// Marks one proposal as approved ("approve") or turned down ("reject"), stamped with me, the
// builder, and the time. The WHERE clause only matches a proposal that is still "proposed", so a
// decided one can never be flipped, and two clicks at once can't both win. Returns false when
// there was nothing to decide (already decided, or no such proposal).
export async function decideProposal(input: DecideInput): Promise<boolean> {
  const rows = await getDb()
    .update(proposals)
    .set({ status: input.decision === "approve" ? "approved" : "turned_down", decidedBy: "builder", decidedAt: new Date() })
    .where(and(eq(proposals.id, input.id), eq(proposals.status, "proposed")))
    .returning({ id: proposals.id });
  return rows.length === 1;
}
