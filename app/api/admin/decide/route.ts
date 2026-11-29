// app/api/admin/decide/route.ts
// WHAT IT'S FOR: POST /api/admin/decide with { id, decision } is what the Approve and Reject
// buttons on the status page call. It checks the SAME sign-in as the status page first, before
// it reads anything, and refuses without it (401). Then it checks the request came from this
// site, checks the input, and records the decision on one pending proposal. It writes one audit
// line (builder, approve or reject, which proposal). It does NOT write a deposit flag.
// This is not an ability of the worker's door (/api/mcp): the worker can never call it.
// WHO USES IT: components/DecideButtons.tsx, on the status page.
// WHY THE NAME: folder path = URL (/api/admin/decide).
//
// PRIVACY: logs the proposal's ID and the decision only. Never a reason, a name or a body.

import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { isSignedIn } from "@/lib/auth/status-access";
import { log } from "@/lib/logger";
import { decideInput, decideProposal, sameOrigin } from "@/lib/status/decide";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

export const POST = withLogging("/api/admin/decide", async (request) => {
  // The sign-in check comes first. Nothing below runs without it.
  if (!(await isSignedIn())) throw new ApiError(401, "UNAUTHORIZED", "Sign in to do this.");
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  const parsed = decideInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_INPUT", "That decision wasn't understood.");

  const decided = await decideProposal(parsed.data);
  if (!decided) throw new ApiError(409, "NOTHING_TO_DECIDE", "That proposal was already decided, or doesn't exist.");

  await recordTouch({ actor: "builder", action: parsed.data.decision, recordId: parsed.data.id, rows: 1 });
  log.info("proposal_decided", { proposalId: parsed.data.id, decision: parsed.data.decision });
  return Response.json({ ok: true, status: parsed.data.decision === "approve" ? "approved" : "turned_down" });
});
