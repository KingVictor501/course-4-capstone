// app/api/delivery/open/route.ts
// WHAT IT'S FOR: POST /api/delivery/open with { token } is how Ben's page (/d) opens his delivery.
// It is public on purpose: the link's key IS the permission, so there is no sign-in. To keep that
// safe:
//   - the key arrives in the request BODY, never in the address, so it never reaches a server log
//     (Ben's link carries it after "#", which a browser never sends to a server);
//   - its shape is checked first (43 link-safe characters); anything else is refused before the
//     database is touched;
//   - only its fingerprint is looked up, and only one delivery can match;
//   - a wrong, expired or revoked link all get the SAME plain 404, so a visitor learns nothing
//     about which links exist; each one counts toward a rate limit per IP (30 in 15 minutes);
//   - the answer holds only the saved review (counts, client codes and first names, standings),
//     never a note, price or spend, and is marked no-store so no cache keeps it. It also carries the
//     one-line disclosure for the top of the page (built from the BUILDER_NAME setting).
// What a load WAS is decided first, and only then is one line written:
//   a known link previewer      -> delivery-preview-ignored (and it is given nothing, only the plain 404)
//   my own signed-in browser    -> delivery-viewed-by-builder
//   anyone else (Ben)           -> delivery-opened
// so a previewer or my own visit is never counted as Ben opening it. Each line names the delivery's
// ID and number (D-003) and whether it is a test. Never the key, a name, the user agent or a body.
// WHO USES IT: components/DeliveryView.tsx, on Ben's page.
// WHY THE NAME: folder path = URL (/api/delivery/open).

import { ApiError } from "@/lib/api-error";
import { isSignedIn } from "@/lib/auth/status-access";
import { recordTouch } from "@/lib/audit";
import { builderNameFrom, disclosureLine } from "@/lib/delivery/disclosure";
import { classifyOpen, deliveryName, OPEN_LINES } from "@/lib/delivery/events";
import { openDelivery } from "@/lib/delivery/store";
import { tokenInput } from "@/lib/delivery/token";
import { log } from "@/lib/logger";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { sameOrigin } from "@/lib/status/decide";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

// What every refused link is told, whatever the reason.
const NOT_FOUND = "This link doesn't open anything. It may have expired or been revoked.";

// Counts one refused link toward the limit, then refuses with the same 404 every time.
// If the limit's database count can't be reached, it still refuses (it never lets a link through).
async function refuse(request: Request, reason: "shape" | "unknown" | "closed", deliveryId?: string): Promise<never> {
  log.info("delivery_open_refused", deliveryId ? { reason, deliveryId } : { reason });
  try {
    await enforceRateLimit("delivery_refused_ip", clientIp(request.headers));
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) throw error;
    log.warn("delivery_limit_unavailable", {});
  }
  throw new ApiError(404, "NOT_FOUND", NOT_FOUND);
}

export const POST = withLogging("/api/delivery/open", async (request) => {
  // Only Ben's page on this site may ask.
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  const parsed = tokenInput.strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(request, "shape");

  const result = await openDelivery(parsed.data.token);
  if (result.kind === "unknown") return refuse(request, "unknown");
  if (result.kind === "closed") return refuse(request, "closed", result.id);

  // Decide what this load was BEFORE writing anything, so the line is right the first time.
  const kind = classifyOpen({ userAgent: request.headers.get("user-agent"), signedIn: await isSignedIn() });
  const line = OPEN_LINES[kind];
  await recordTouch({ actor: line.actor, action: line.action, recordId: result.id });
  log.info(line.event, { deliveryId: result.id, name: deliveryName(result.seq), test: result.test });
  // A previewer gets nothing but the plain refusal. It isn't counted as a refused link either.
  if (kind === "preview") {
    return Response.json({ error: { code: "NOT_FOUND", message: NOT_FOUND } }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  // The disclosure line is built here, from the one BUILDER_NAME setting, so no name is typed into the page.
  const disclosure = disclosureLine(builderNameFrom(process.env.BUILDER_NAME));
  return Response.json({ ok: true, delivery: result.content, disclosure }, { headers: { "Cache-Control": "no-store" } });
});
