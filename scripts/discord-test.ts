// scripts/discord-test.ts
// WHAT IT'S FOR: sends one test message to the Discord channel set in DISCORD_WEBHOOK_URL, so I can
// see the connection works before anything depends on it. Prints "sent" or "failed". It never
// prints the address, and the message holds no records.
// WHO USES IT: `npm run discord:test`, by me, the builder. It reads .env.local on my computer.
// WHY THE NAME: a "script" is a one-off command-line program, so it sits in /scripts; ".ts" = no screen code.

import { sendDiscordMessage } from "../lib/discord";

// Load .env.local for local runs (built into Node). Does not overwrite variables already set.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local. sendDiscordMessage will say the setting is missing.
}

async function main(): Promise<void> {
  const sent = await sendDiscordMessage("Test message from the Digest worker for Fade Factory (a made-up shop). Nothing to do.");
  console.log(sent ? "sent: check the channel" : "failed: see the log line above (it never shows the address)");
  process.exit(sent ? 0 : 1);
}

void main();
