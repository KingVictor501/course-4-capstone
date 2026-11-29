// app/api/admin/decide/route.ts
// WHAT IT'S FOR: POST /api/admin/decide with { id, decision } is what the buttons on the status page
// call. It checks the SAME sign-in as the status page first, before it reads anything, and refuses
// without it (401). Then it checks the request came from this site, checks the input, and:
//   Reject   marks a pending proposal turned down and changes nothing else. It then shows on the
//            status page under "Needs you" until I press Handled.
//   Approve  marks it approved and, for a "deposit" or "pass", sets the client's flag in the same
//            statement (lib/status/decide.ts). The hand-off calls change nothing.
//   Handled  marks a turned-down proposal handled (I dealt with that client myself).
// A decision on a proposal that is no longer pending is a REPLAY: nothing changes, one log line
// says it was ignored, and no confirmation message is sent. A new decision gets one audit line, and
// an applied change gets one log line naming the client and the flag's value before and after,
// plus a confirmation message in Discord.
// This is not an ability of the worker's door (/api/mcp): the worker can never call it.
// WHO USES IT: components/DecideButtons.tsx and components/HandledButton.tsx, on the status page.
// WHY THE NAME: folder path = URL (/api/admin/decide).
//
// PRIVACY: logs IDs, the client code, the decision and a flag's before and after values only. Never a reason, a name or a body.

import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { isSignedIn } from "@/lib/auth/status-access";
import { statusLink } from "@/lib/digest/proposal";
import { sendDiscordMessage } from "@/lib/discord";
import { log } from "@/lib/logger";
import { confirmationMessage, decideInput, decideProposal, sameOrigin } from "@/lib/status/decide";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

export const POST = withLogging("/api/admin/decide", async (request) => {
  // The sign-in check comes first. Nothing below runs without it.
  if (!(await isSignedIn())) throw new ApiError(401, "UNAUTHORIZED", "Sign in to do this.");
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  const parsed = decideInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_INPUT", "That decision wasn't understood.");
  const { id, decision } = parsed.data;

  const result = await decideProposal(parsed.data);

  if (result.kind === "refused") throw new ApiError(409, "NOTHING_TO_DECIDE", "That proposal can't be decided: it doesn't exist, or it can't be applied.");

  // A replay: the proposal was already decided. Change nothing, say so, send nothing.
  if (result.kind === "replay") {
    await recordTouch({ actor: "builder", action: "decide-replay", recordId: id, rows: 0 });
    log.info("decision_replay_ignored", { proposalId: id, attempted: decision, current: result.status });
    return Response.json({ ok: true, replay: true, status: result.status });
  }

  if (result.kind === "handled") {
    await recordTouch({ actor: "builder", action: "handled", recordId: id, rows: 1 });
    log.info("proposal_handled", { proposalId: id, clientKey: result.clientKey });
    return Response.json({ ok: true, status: "handled" });
  }

  // A new decision.
  await recordTouch({ actor: "builder", action: decision, recordId: id, rows: 1 });
  log.info("proposal_decided", { proposalId: id, decision, applied: result.change !== null });
  // The one line that names the client and the flag's value before and after the change.
  if (result.change) {
    log.info("client_flag_changed", { proposalId: id, clientKey: result.clientKey, field: result.change.field, before: result.change.before, after: result.change.after });
  }
  // The confirmation goes out only now, because the decision is new. If Discord fails, the decision stands.
  const sent = await sendDiscordMessage(confirmationMessage(result, statusLink(process.env.APP_URL)));
  return Response.json({ ok: true, status: result.status, applied: result.change !== null, confirmation: sent ? "sent" : "not sent" });
});
