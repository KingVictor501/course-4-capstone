// lib/discord.ts
// WHAT IT'S FOR: posts one plain text message to a Discord channel through a webhook (a private
// web address Discord gives a channel; whoever has it can post there). The Digest uses it for the
// builder's approval messages and, later, the weekly review for Ben.
//   sendDiscordMessage   posts the text and says whether it worked (true or false). It never throws.
// The webhook address comes from the DISCORD_WEBHOOK_URL setting (.env.local on my computer, the
// host's settings on Vercel). It is never written in code and never logged.
// WHO USES IT: scripts/discord-test.ts (`npm run discord:test`), and the approval and delivery
// steps once they're built. Tested by lib/discord.test.ts.
// WHY THE NAME: it talks to Discord; ".ts" = no screen code.
//
// PRIVACY: a failure logs only a short reason and a status number. Never the address, never the
// message text (a message could carry a record's details), and never an error's own message
// (a failed request's message can contain the address).

import { log } from "./logger";

// Discord's limit for one message's text (Execute Webhook docs: "up to 2000 characters").
export const DISCORD_MAX_CHARS = 2000;
// How long to wait for Discord before giving up, so a slow Discord can't hang the worker.
const TIMEOUT_MS = 10_000;
// A real Discord webhook address starts like this. Anything else is refused before anything is sent,
// so a typo in the setting can never send the message somewhere else.
const WEBHOOK_PREFIX = "https://discord.com/api/webhooks/";

// The parts sendDiscordMessage needs from outside, so tests can swap in fakes (no real Discord).
export type DiscordDeps = {
  fetch: typeof fetch;
  webhookUrl: string | undefined;
};

// Logs why a post failed, with no address and no message text, and returns false.
function failed(details: Record<string, unknown>): false {
  log.warn("discord_post_failed", details);
  return false;
}

// Posts one plain text message. Returns true if Discord accepted it, false if anything went wrong
// (and writes one log line saying so). A JSON body with a "content" field is what Discord's
// Execute Webhook expects. "allowed_mentions: { parse: [] }" tells Discord to ping nobody, even if
// the text contains @everyone or a role, so a message can never wake up a whole server.
export async function sendDiscordMessage(
  text: string,
  deps: DiscordDeps = { fetch: globalThis.fetch, webhookUrl: process.env.DISCORD_WEBHOOK_URL },
): Promise<boolean> {
  const url = deps.webhookUrl?.trim();
  if (!url) return failed({ reason: "not_configured" });
  if (!url.startsWith(WEBHOOK_PREFIX)) return failed({ reason: "bad_webhook_address" });
  if (text.trim() === "") return failed({ reason: "empty_message" });

  // Cut the text to Discord's limit (and mark the cut) instead of having Discord refuse it.
  const content = text.length > DISCORD_MAX_CHARS ? `${text.slice(0, DISCORD_MAX_CHARS - 1)}…` : text;

  try {
    const response = await deps.fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      // Never follow a redirect to somewhere else, and never wait forever.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Discord answers 204 (no wait) or 200 (with the message). Anything outside 200 to 299 is a failure.
    if (response.ok) return true;
    // 429 means "too many messages, wait": Discord says how long in the Retry-After header.
    const retryAfter = Number(response.headers.get("retry-after"));
    return failed({ reason: "refused", status: response.status, ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSec: retryAfter } : {}) });
  } catch (error) {
    // Only the KIND of error (e.g. TimeoutError, TypeError). Its message can contain the address.
    return failed({ reason: "network", kind: error instanceof Error ? error.name : "unknown" });
  }
}
