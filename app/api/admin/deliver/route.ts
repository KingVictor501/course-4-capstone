// app/api/admin/deliver/route.ts
// WHAT IT'S FOR: POST /api/admin/deliver is what the Deliveries buttons on the status page call.
// It checks the SAME sign-in as the status page first, before it reads anything, and refuses
// without it (401). Then it checks the request came from this site, checks the input, and:
//   make    builds one week's review for Ben from records marked sample or recipient, saves it, and
//           answers with its private link. It can be marked "test" (my own taps, not Ben's); every log
//           line about it then says so. This is a DRY RUN: nothing is posted anywhere. One audit
//           line and one log line, "sent (dry run)", say what was made and where it would have gone.
//   revoke  stops one delivery's link from opening anything. A repeat changes nothing.
// The link carries a key, so it is answered ONCE, to the signed-in builder only, with no-store so
// no cache keeps it. The key is never logged and never stored (only its fingerprint is).
// This is not an ability of the worker's door (/api/mcp): the worker can never make a delivery.
// WHO USES IT: components/DeliveryPanel.tsx and components/RevokeDeliveryButton.tsx, on the status page.
// WHY THE NAME: folder path = URL (/api/admin/deliver).
//
// PRIVACY: logs the delivery's ID, the week, counts and where it would have gone. Never the link,
// the key, a name, a note or a body.

import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { isSignedIn } from "@/lib/auth/status-access";
import { deliveryName } from "@/lib/delivery/events";
import { DRY_RUN_DESTINATION, deliverInput, makeDelivery, revokeDelivery } from "@/lib/delivery/store";
import { deliveryLink } from "@/lib/delivery/token";
import { log } from "@/lib/logger";
import { sameOrigin } from "@/lib/status/decide";
import { withLogging } from "@/lib/with-logging";

export const dynamic = "force-dynamic";

export const POST = withLogging("/api/admin/deliver", async (request) => {
  // The sign-in check comes first. Nothing below runs without it.
  if (!(await isSignedIn())) throw new ApiError(401, "UNAUTHORIZED", "Sign in to do this.");
  if (!sameOrigin(request)) throw new ApiError(403, "FORBIDDEN", "That request wasn't allowed.");

  const parsed = deliverInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "BAD_INPUT", "That request wasn't understood. A week starts on a Tuesday (YYYY-MM-DD).");

  if (parsed.data.action === "revoke") {
    const { id } = parsed.data;
    const revoked = await revokeDelivery(id);
    if (!revoked) {
      // No such delivery, or already revoked: nothing changes.
      log.info("delivery_revoke_ignored", { deliveryId: id });
      return Response.json({ ok: true, revoked: false });
    }
    await recordTouch({ actor: "builder", action: "delivery-revoke", recordId: id, rows: 1 });
    log.info("delivery_revoked", { deliveryId: id });
    return Response.json({ ok: true, revoked: true });
  }

  const { weekStart, test } = parsed.data;
  // The link is built from this site's own address (APP_URL), or the address this request came to.
  const link = (token: string) => deliveryLink(process.env.APP_URL, token) ?? deliveryLink(new URL(request.url).origin, token);
  const made = await makeDelivery(weekStart, test === true);
  if (!made) throw new ApiError(409, "EMPTY_WEEK", "That week has no records to deliver.");

  await recordTouch({ actor: "builder", action: "delivery-dry-run", recordId: made.id, rows: made.content.totals.appointments });
  // The "sent (dry run)" line: what was made, for which week, how much, where it would have gone,
  // and whether it is my own test.
  log.info("delivery_sent", {
    status: "sent (dry run)",
    deliveryId: made.id,
    name: deliveryName(made.seq),
    test: made.test,
    weekStart,
    mark: made.mark,
    sentTo: DRY_RUN_DESTINATION,
    appointments: made.content.totals.appointments,
    clientsListed: made.content.clients.length,
  });

  return Response.json(
    { ok: true, id: made.id, link: link(made.token), expiresAt: made.expiresAt.toISOString() },
    // The answer carries the link's key: no cache may keep it.
    { headers: { "Cache-Control": "no-store" } },
  );
});
