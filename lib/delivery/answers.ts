// lib/delivery/answers.ts
// WHAT IT'S FOR: Ben's answer to a delivery, from the two buttons on his page:
//   answerInput   what his page may send: the link's key and either "looks_right", or "fix" with a note
//                 (1 to 500 characters of plain text; no control characters)
//   saveAnswer    saves the answer in ONE statement that says "insert unless this delivery already has
//                 one". The database's unique rule picks the winner, so a second tap, or two taps at
//                 once, can never replace the first. It returns saved, or the first answer's kind.
// An answer changes no appointment, proposal or client flag and approves nothing: this file reads and
// writes only the delivery_answers table. The note is kept there and shown only on my status page.
// saveAnswer never reads a note back: the replay path selects the answer's kind and nothing else.
// WHO USES IT: app/api/delivery/answer/route.ts. The input rules are tested by lib/delivery/answers.test.ts.
// WHY THE NAME: Ben's answers to a delivery; ".ts" = no screen code.

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { deliveryAnswers } from "../db/schema";
import { tokenInput } from "./token";

// The longest note Ben may send.
export const NOTE_MAX = 500;

export type Answer = "looks_right" | "fix";

// Plain text only: no control characters except a new line or tab.
const NOTE_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

// A note: trimmed, 1 to 500 characters, plain text.
const noteText = z
  .string()
  .trim()
  .min(1)
  .max(NOTE_MAX)
  .refine((text) => !NOTE_FORBIDDEN.test(text), "Plain text only.");

// What Ben's page may send. Looks right carries no note; Fix this must carry one. Anything else, or
// anything extra, is refused.
export const answerInput = z.discriminatedUnion("answer", [
  z.object({ token: tokenInput.shape.token, answer: z.literal("looks_right") }).strict(),
  z.object({ token: tokenInput.shape.token, answer: z.literal("fix"), note: noteText }).strict(),
]);

export type AnswerInput = z.infer<typeof answerInput>;

// What saving did: this answer is now the delivery's answer, or the delivery already had one (and
// its kind is returned so the page can say what stands). The note is never returned.
export type SaveResult = { saved: true } | { saved: false; standing: Answer };

// Saves Ben's answer unless the delivery already has one.
export async function saveAnswer(deliveryId: string, input: AnswerInput): Promise<SaveResult> {
  const db = getDb();
  const inserted = await db
    .insert(deliveryAnswers)
    .values({ deliveryId, answer: input.answer, note: input.answer === "fix" ? input.note : null })
    .onConflictDoNothing()
    .returning({ id: deliveryAnswers.id });
  if (inserted.length === 1) return { saved: true };

  // Not saved: the first answer stands. Read only its kind, never its note.
  const [first] = await db.select({ answer: deliveryAnswers.answer }).from(deliveryAnswers).where(eq(deliveryAnswers.deliveryId, deliveryId)).limit(1);
  return { saved: false, standing: first?.answer === "fix" ? "fix" : "looks_right" };
}
