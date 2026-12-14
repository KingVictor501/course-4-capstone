// components/NoteDoneButton.tsx
// WHAT IT'S FOR: the Done button on one note in the status page's "Notes from Ben" queue. A click
// sends POST /api/admin/note-done with the note's ID (the browser adds the sign-in cookie by
// itself), then refreshes the page, and the note leaves the queue. It changes nothing else.
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: a button that marks a note done; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NoteDoneButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Sends "done". Only a plain message from the server is ever shown, never details.
  async function done() {
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/admin/note-done", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    if (response?.ok) {
      router.refresh();
      return;
    }
    const body = (await response?.json().catch(() => null)) as { error?: { message?: string } } | null;
    setProblem(body?.error?.message ?? "Couldn't reach the server. Try again.");
    setBusy(false);
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => void done()}>
        Done
      </button>
      {problem && <span className="text-sm">{problem}</span>}
    </span>
  );
}
