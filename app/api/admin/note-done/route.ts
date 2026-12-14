// app/api/admin/note-done/route.ts
// WHAT IT'S FOR: POST /api/admin/note-done with { id } is what the Done button on a note in the
// status page's "Notes from Ben" queue calls. It checks the SAME sign-in as the status page first,
// before it reads anything, and refuses without it (401). Then it checks the request came from this
// site, checks the input (one ID, nothing else), and:
//   done      the note leaves the queue. One audit line (delivery-note-done) and one log line.
//   replay    it was already Done: nothing changes, one audit line and one log line say so.
//   missing   there is no such note: a plain 404.
// Done changes only the note's own "done" time. It touches no appointment, proposal or client flag.
// This is not an ability of the worker's door (/api/mcp): the worker can never call it.
// WHO USES IT: components/NoteDoneButton.tsx, on the status page.
// WHY THE NAME: folder path = URL (/api/admin/note-done).
//
// PRIVACY: logs the delivery's ID and number and whether it's a test. Never the note, a name or a body.

import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { isSignedIn } from "@/lib/auth/status-access";
import { deliveryName } from "@/lib/delivery/events";
import { markNoteDone, noteDoneInput } from "@/lib/delivery/notes";
import { log } from "@/lib/logger";
import { sameOrigin } from "@/lib/status/decide";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

export const POST = withLogging("/api/admin/note-done", async (request) => {
  // The sign-in check comes first. Nothing below runs without it.
  if (!(await isSignedIn())) throw new ApiError(401, "UNAUTHORIZED", "Sign in to do this.");
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  const parsed = noteDoneInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_INPUT", "That wasn't understood.");

  const result = await markNoteDone(parsed.data.id);
  if (result.kind === "missing") throw new ApiError(404, "NOT_FOUND", "There is no such note.");

  // A repeat: the note was already Done. Nothing changes.
  if (result.kind === "replay") {
    await recordTouch({ actor: "builder", action: "delivery-note-done-replay", recordId: parsed.data.id, rows: 0 });
    log.info("delivery_note_done_replay_ignored", { noteId: parsed.data.id });
    return Response.json({ ok: true, replay: true });
  }

  await recordTouch({ actor: "builder", action: "delivery-note-done", recordId: result.deliveryId, rows: 1 });
  log.info("delivery_note_done", { deliveryId: result.deliveryId, name: deliveryName(result.seq), test: result.test });
  return Response.json({ ok: true, replay: false });
});
