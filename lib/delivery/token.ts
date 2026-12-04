// lib/delivery/token.ts
// WHAT IT'S FOR: the private link that opens one delivery, and the rules for when it may open:
//   newToken        a fresh random key for one link (32 random bytes, 43 characters)
//   tokenHash       the key's fingerprint (SHA-256), the only form the database ever stores
//   tokenInput      the input check for a key someone sends: exactly 43 link-safe characters
//   deliveryLink    the link itself: <site>/d#<key>
//   expiresAt       when a new link stops working (DELIVERY_DAYS after it was made)
//   isOpenable      may this delivery be shown? Only if it's marked sample or recipient, hasn't
//                   expired and hasn't been revoked
//
// HOW THE KEY REACHES THE PAGE: it's made on the server when I press the button, shown to me once,
// and travels in the link AFTER the "#". A browser never sends the part after "#" to any server,
// so the key never shows up in a server or Vercel log. Ben's page reads it in the browser and
// sends it in the body of one request; the server hashes it and looks the hash up. The key itself
// is never stored or logged anywhere. Anyone holding the link can open that one delivery, so a link
// expires and can be revoked.
// No timing-safe compare is needed: the database looks up the hash, and a hash of a 32-byte random
// key reveals nothing useful about the key.
// WHO USES IT: the deliver route (makes a link) and the open route (checks one). Tested by
// lib/delivery/token.test.ts.
// WHY THE NAME: the token is the key inside the link; ".ts" = no screen code.

import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { appOrigin } from "../digest/proposal";
import { isReviewable } from "../digest/marks";

// How long a link works. Long enough for the link to still open whenever the work is graded;
// the Revoke button ends it sooner.
export const DELIVERY_DAYS = 90;

// 32 random bytes written in base64url (A-Z, a-z, 0-9, "-" and "_", no padding) is always 43 characters.
export const TOKEN_LENGTH = 43;

// A fresh key for one link. Comes from the operating system's secure random source.
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

// The key's fingerprint, as 64 lowercase hex characters (the only shape the database accepts).
export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// The input check for a key sent from Ben's page. Anything else is refused before the database
// is touched.
export const tokenInput = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "That link isn't valid."),
});

// The link for one delivery, or null when APP_URL isn't usable. The key goes after "#" so it
// never reaches a server.
export function deliveryLink(rawAppUrl: string | undefined, token: string): string | null {
  const origin = appOrigin(rawAppUrl);
  return origin ? `${origin}/d#${token}` : null;
}

// When a link made at "now" stops working.
export function expiresAt(now: Date): Date {
  return new Date(now.getTime() + DELIVERY_DAYS * 24 * 60 * 60 * 1000);
}

// The parts of a saved delivery that decide whether its link may open it.
export type DeliveryAccess = { mark: string; expiresAt: Date; revokedAt: Date | null };

// True only for a delivery marked sample or recipient (never test), before its expiry, not revoked.
export function isOpenable(delivery: DeliveryAccess, now: Date): boolean {
  return isReviewable(delivery.mark) && delivery.revokedAt === null && now.getTime() < delivery.expiresAt.getTime();
}
