// lib/delivery/notice.ts
// WHAT IT'S FOR: the Discord message to me (the builder) when Ben answers a delivery.
//   answerNotice   says that an answer arrived, which delivery (D-004), whether it is my own test, and
//                  which button. For Fix this it says a note is waiting, and where.
// It takes NO note and NO key: the words Ben wrote and the link he used can't reach Discord, because
// this function is never given them. The status page address is the one place to read the note.
// WHO USES IT: app/api/delivery/answer/route.ts. Tested by lib/delivery/notice.test.ts.
// WHY THE NAME: the notice that an answer arrived; ".ts" = no screen code.

import { deliveryName } from "./events";

// What the message needs: the delivery's number, whether it's a test, the button, and the status
// page's address (or null if APP_URL isn't usable).
export type NoticeInput = { seq: number; test: boolean; answer: "looks_right" | "fix"; statusLink: string | null };

// The message text. Plain words, never the note, never Ben's link.
export function answerNotice({ seq, test, answer, statusLink }: NoticeInput): string {
  const what = answer === "fix" ? "Fix this. A note is waiting for you" : "Looks right";
  const lines = [`Ben answered delivery ${deliveryName(seq)}${test ? " (a test)" : ""}: ${what}.`];
  if (answer === "fix") lines.push(statusLink ? `Read it on your status page, under Notes from Ben: ${statusLink}` : "Read it on your status page, under Notes from Ben.");
  return lines.join("\n");
}
