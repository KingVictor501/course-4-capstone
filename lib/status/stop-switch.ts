// lib/status/stop-switch.ts
// WHAT IT'S FOR: the stop switch, as the status page shows and changes it:
//   switchInput    what the button may send: exactly { paused: true } or { paused: false }
//   readSwitch     is the worker paused, and when was the switch last changed?
//   setSwitch      changes the switch in ONE statement, only if it's different, so pressing the
//                  same button twice changes nothing the second time (a "replay")
//   switchMessage  the Discord notice sent only when the switch really changed
// The switch is settings.paused, the one value the door checks at the start of every propose_call
// (lib/digest/proposal-save.ts). While it's on, every proposal is refused and nothing is saved.
// read_week ignores it on purpose: reading harms no one.
// WHO USES IT: app/api/admin/stop-switch/route.ts and app/admin/status/page.tsx. The pure parts
// are tested by lib/status/stop-switch.test.ts.
// WHY THE NAME: it's the stop switch; ".ts" = no screen code.

import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { settings } from "../db/schema";

// The button sends exactly one field. Anything extra is refused.
export const switchInput = z.object({ paused: z.boolean() }).strict();

export type SwitchInput = z.infer<typeof switchInput>;

// Where the switch stands. "updatedAt" is an ISO time, or null if the settings row is missing.
export type SwitchState = { paused: boolean; updatedAt: string | null };

// Reads the switch. A missing settings row counts as paused, the same way the door treats it.
export async function readSwitch(): Promise<SwitchState> {
  const [row] = await getDb().select({ paused: settings.paused, updatedAt: settings.updatedAt }).from(settings).where(eq(settings.id, 1));
  return row ? { paused: row.paused, updatedAt: row.updatedAt.toISOString() } : { paused: true, updatedAt: null };
}

// Sets the switch, only if it's different from what's asked. True when it changed now; false when
// it was already that way (nothing is written then).
export async function setSwitch(paused: boolean): Promise<boolean> {
  const changed = await getDb()
    .update(settings)
    .set({ paused, updatedAt: new Date() })
    .where(and(eq(settings.id, 1), ne(settings.paused, paused)))
    .returning({ id: settings.id });
  return changed.length === 1;
}

// The Discord notice for a real change. Says what the switch now does, plus the status page link.
// Never a key, a record or anything else.
export function switchMessage(paused: boolean, link: string | null): string {
  const text = paused
    ? "STOP SWITCH ON: the worker is paused. Every proposal is refused and nothing is saved until you resume it."
    : "Stop switch off: the worker may propose calls again. Nothing is applied without your yes.";
  return link ? `${text}\nStatus page: ${link}` : text;
}
