// app/api/admin/decide/route.ts
// WHAT IT'S FOR: POST /api/admin/decide with { id, decision } is what the Approve and Reject
// buttons on the status page call. It checks the SAME sign-in as the status page first, before
// it reads anything, and refuses without it (401). Then it checks the request came from this
// site, checks the input, and decides one pending proposal:
//   Reject   marks it turned down and changes nothing else.
//   Approve  marks it approved and, for a "deposit" or "pass", sets the client's flag in the same
//            statement (lib/status/decide.ts). The hand-off calls change nothing.
// It writes one audit line (builder, approve or reject, which proposal), and for an applied change
// one log line naming the client and the flag's value before and after.
// This is not an ability of the worker's door (/api/mcp): the worker can never call it.
// WHO USES IT: components/DecideButtons.tsx, on the status page.
// WHY THE NAME: folder path = URL (/api/admin/decide).
//
// PRIVACY: logs IDs, the client code, the decision and a flag's before and after values only. Never a reason, a name or a body.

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
  if (!decided.ok) throw new ApiError(409, "NOTHING_TO_DECIDE", "That proposal was already decided, can't be applied, or doesn't exist.");

  await recordTouch({ actor: "builder", action: parsed.data.decision, recordId: parsed.data.id, rows: 1 });
  log.info("proposal_decided", { proposalId: parsed.data.id, decision: parsed.data.decision, applied: decided.change !== null });
  // The one line that names the client and the flag's value before and after the change.
  if (decided.change) {
    log.info("client_flag_changed", { proposalId: parsed.data.id, clientKey: decided.clientKey, field: decided.change.field, before: decided.change.before, after: decided.change.after });
  }
  return Response.json({ ok: true, status: decided.status, applied: decided.change !== null });
});
