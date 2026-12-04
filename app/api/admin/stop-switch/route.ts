// app/api/admin/stop-switch/route.ts
// WHAT IT'S FOR: POST /api/admin/stop-switch with { paused } is what the Stop switch button on the
// status page calls. It checks the SAME sign-in as the status page first, before it reads or
// changes anything, and refuses without it (401). Then it checks the request came from this site,
// checks the input, and sets the switch:
//   changed    one audit line (stop-switch-on or stop-switch-off), one log line, and one Discord
//              notice saying what the switch now does
//   unchanged  it was already that way (the button was pressed twice): nothing is written, one log
//              line says so, and no notice is sent
// The door (/api/mcp) reads the same switch at the start of every propose_call, so a pause takes
// effect on the worker's very next proposal, even in the middle of a run.
// This is not an ability of the worker's door: the worker can never flip the switch.
// WHO USES IT: components/StopSwitchButton.tsx, on the status page.
// WHY THE NAME: folder path = URL (/api/admin/stop-switch).
//
// PRIVACY: logs only whether the worker is now paused. Never a key or a body.

import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { isSignedIn } from "@/lib/auth/status-access";
import { statusLink } from "@/lib/digest/proposal";
import { sendDiscordMessage } from "@/lib/discord";
import { log } from "@/lib/logger";
import { sameOrigin } from "@/lib/status/decide";
import { setSwitch, switchInput, switchMessage } from "@/lib/status/stop-switch";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

export const POST = withLogging("/api/admin/stop-switch", async (request) => {
  // The sign-in check comes first. Nothing below runs without it.
  if (!(await isSignedIn())) throw new ApiError(401, "UNAUTHORIZED", "Sign in to do this.");
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  const parsed = switchInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_INPUT", "That request wasn't understood.");
  const { paused } = parsed.data;

  const changed = await setSwitch(paused);
  if (!changed) {
    // Pressed twice: it was already that way. Nothing written, nothing sent.
    log.info("stop_switch_unchanged", { paused });
    return Response.json({ ok: true, paused, changed: false });
  }

  await recordTouch({ actor: "builder", action: paused ? "stop-switch-on" : "stop-switch-off", rows: 1 });
  log.info("stop_switch_changed", { paused });
  // The notice goes out only now, because the switch really changed. If Discord fails, the switch stands.
  const sent = await sendDiscordMessage(switchMessage(paused, statusLink(process.env.APP_URL)));
  return Response.json({ ok: true, paused, changed: true, notice: sent ? "sent" : "not sent" });
});
