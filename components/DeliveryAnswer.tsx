// components/DeliveryAnswer.tsx
// WHAT IT'S FOR: the two answer buttons at the bottom of Ben's page:
//   Looks right   sends that answer at once
//   Fix this      opens a box first ("What should change?") with a Send button under it. Nothing is
//                 sent until Ben has written something: an empty box is refused here, and again on
//                 the server.
// Each delivery takes ONE answer. After it is sent, the buttons give way to a thank-you; if a second
// answer is ever sent (an old tab, a double tap), the server changes nothing and says which answer
// stands, and this page says so too.
// The link's key is read from after the "#" at the moment of the tap and goes only in the BODY of one
// request to /api/delivery/answer: never in an address. The note is never shown again on this page.
// WHO USES IT: components/DeliveryView.tsx.
// WHY THE NAME: Ben's answer to the delivery; ".tsx" = screen code.

"use client";

import { useState } from "react";

// The longest note the server accepts.
const NOTE_MAX = 500;

type Answer = "looks_right" | "fix";

// How each answer reads to Ben.
const WORDS: Record<Answer, string> = { looks_right: "Looks right", fix: "Fix this" };

export default function DeliveryAnswer() {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Sends one answer. Only a plain message from the server is ever shown, never details.
  async function send(answer: Answer) {
    if (answer === "fix" && note.trim() === "") {
      setProblem("Write what should change first.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const token = window.location.hash.slice(1);
    const response = await fetch("/api/delivery/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(answer === "fix" ? { token, answer, note } : { token, answer }),
      cache: "no-store",
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { saved?: boolean; answer?: Answer; error?: { message?: string } } | null;
    setBusy(false);
    if (response?.ok && body?.answer) {
      setNote("");
      setWriting(false);
      setDone(
        body.saved
          ? "Thank you. Your answer was received."
          : `Your answer was already received (${WORDS[body.answer]}). It stands, and this one changed nothing.`,
      );
      return;
    }
    setProblem(body?.error?.message ?? "Couldn't send that. Please try again.");
  }

  if (done) return <p className="rounded-lg border border-border bg-surface p-3">{done}</p>;

  return (
    <section className="grid gap-2">
      <h2>Your answer</h2>
      {!writing && (
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} onClick={() => void send("looks_right")}>
            Looks right
          </button>
          <button type="button" disabled={busy} onClick={() => setWriting(true)}>
            Fix this
          </button>
        </span>
      )}
      {writing && (
        <div className="grid gap-2">
          <label htmlFor="delivery-note">What should change?</label>
          <textarea id="delivery-note" rows={4} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
          <span className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy} onClick={() => void send("fix")}>
              Send
            </button>
            <button type="button" disabled={busy} onClick={() => (setWriting(false), setProblem(null))}>
              Cancel
            </button>
          </span>
        </div>
      )}
      {problem && <p className="text-sm">{problem}</p>}
    </section>
  );
}
