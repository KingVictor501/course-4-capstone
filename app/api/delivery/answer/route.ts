// app/api/delivery/answer/route.ts
// WHAT IT'S FOR: POST /api/delivery/answer is what the two buttons on Ben's page (Looks right, Fix this)
// call. Like the open route it is public on purpose (the link's key IS the permission), so it is
// strict, and it checks in this order before anything is written:
//   1. the request came from this site (sameOrigin);
//   2. the key's shape (43 link-safe characters), else the same plain 404 as a wrong link;
//   3. the answer's shape: Looks right with no note, or Fix this with 1 to 500 characters, else a plain 400;
//   4. the key belongs to a delivery that may open (not expired or revoked), else the same plain 404;
//   5. the load isn't a known link previewer (a previewer is turned away and nothing is written).
// Then ONE statement saves the answer unless the delivery already has one (lib/delivery/answers.ts):
//   first answer   saved. One audit line (delivery-answered), a Discord message to the builder that an
//                  answer arrived (which delivery and which button, never the note or Ben's link), and
//                  one log line that says which button and, for Fix this, only "queued": never the
//                  note's words. If Discord fails the answer still stands.
//   any later tap  changes nothing. One audit line and one log line (delivery-answer-replay-ignored);
//                  the answer tells Ben which answer stands.
// An answer changes no appointment, proposal or client flag and approves nothing: this route imports
// nothing that could. The note goes to its own table, which the worker's door cannot read.
// WHO USES IT: components/DeliveryAnswer.tsx, on Ben's page.
// WHY THE NAME: folder path = URL (/api/delivery/answer).
//
// PRIVACY: logs the delivery's ID and number, whether it is a test, and which button. Never the key,
// the note, the user agent or a body.

import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { isSignedIn } from "@/lib/auth/status-access";
import { answerInput, saveAnswer } from "@/lib/delivery/answers";
import { classifyOpen, deliveryName } from "@/lib/delivery/events";
import { answerNotice } from "@/lib/delivery/notice";
import { openDelivery } from "@/lib/delivery/store";
import { tokenInput } from "@/lib/delivery/token";
import { appOrigin } from "@/lib/digest/proposal";
import { sendDiscordMessage } from "@/lib/discord";
import { log } from "@/lib/logger";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { sameOrigin } from "@/lib/status/decide";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

// What every refused link is told, whatever the reason (the same words as the open route).
const NOT_FOUND = "This link doesn't open anything. It may have expired or been revoked.";

// Counts one refused link toward the limit, then refuses with the same 404 every time.
async function refuse(request: Request, reason: "shape" | "unknown" | "closed", deliveryId?: string): Promise<never> {
  log.info("delivery_answer_refused", deliveryId ? { reason, deliveryId } : { reason });
  try {
    await enforceRateLimit("delivery_refused_ip", clientIp(request.headers));
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) throw error;
    log.warn("delivery_limit_unavailable", {});
  }
  throw new ApiError(404, "NOT_FOUND", NOT_FOUND);
}

export const POST = withLogging("/api/delivery/answer", async (request) => {
  // 1. Only Ben's page on this site may ask.
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  // 2. The key's shape, before the answer is even looked at.
  const body: unknown = await request.json().catch(() => null);
  const key = typeof body === "object" && body !== null ? (body as Record<string, unknown>).token : undefined;
  if (!tokenInput.safeParse({ token: key }).success) return refuse(request, "shape");

  // 3. The answer's shape. A fix with no words is refused here, before the database is touched.
  const parsed = answerInput.safeParse(body);
  if (!parsed.success) throw new ApiError(400, "BAD_INPUT", "Choose an answer. A fix needs a few words about what should change (up to 500 characters).");

  // 4. The key must open a delivery that may be shown.
  const result = await openDelivery(parsed.data.token);
  if (result.kind === "unknown") return refuse(request, "unknown");
  if (result.kind === "closed") return refuse(request, "closed", result.id);

  // 5. Decide who is answering BEFORE anything is written. A previewer is turned away with nothing saved.
  const kind = classifyOpen({ userAgent: request.headers.get("user-agent"), signedIn: await isSignedIn() });
  if (kind === "preview") {
    return Response.json({ error: { code: "NOT_FOUND", message: NOT_FOUND } }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  // My own taps (signed in) are written as mine; everyone else is the recipient.
  const actor = kind === "builder" ? "builder" : "recipient";
  const name = deliveryName(result.seq);

  const saved = await saveAnswer(result.id, parsed.data);
  if (saved.saved) {
    await recordTouch({ actor, action: "delivery-answered", recordId: result.id, rows: 1 });
    // Tell the builder an answer arrived. The notice is built from the number and the button only, so
    // the note and Ben's link can't reach Discord. If Discord fails, the answer still stands.
    const origin = appOrigin(process.env.APP_URL);
    const notice = await sendDiscordMessage(answerNotice({ seq: result.seq, test: result.test, answer: parsed.data.answer, statusLink: origin ? `${origin}/admin/status` : null }));
    // For Fix this the log says only that a note was queued, never what it says.
    log.info("delivery_answered", { deliveryId: result.id, name, test: result.test, answer: parsed.data.answer, note: parsed.data.answer === "fix" ? "queued" : "none", by: kind, notice: notice ? "sent" : "not sent" });
    return Response.json({ ok: true, saved: true, answer: parsed.data.answer }, { headers: { "Cache-Control": "no-store" } });
  }

  // A later tap: nothing changes. Repeated taps are limited, then logged as a replay.
  await enforceRateLimit("delivery_replay_ip", clientIp(request.headers));
  await recordTouch({ actor, action: "delivery-answer-replay-ignored", recordId: result.id, rows: 0 });
  log.info("delivery_answer_replay_ignored", { deliveryId: result.id, name, test: result.test, attempted: parsed.data.answer, standing: saved.standing, by: kind });
  return Response.json({ ok: true, saved: false, answer: saved.standing }, { headers: { "Cache-Control": "no-store" } });
});
