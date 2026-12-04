// components/StopSwitchButton.tsx
// WHAT IT'S FOR: the Pause / Resume button in the Stop switch section of the status page.
//   Pause   one click: stopping has to be fast
//   Resume  asks once more on the page ("Yes, resume" / "Cancel"), because resuming is the
//           direction that lets the worker save proposals again
// A click sends POST /api/admin/stop-switch (the browser adds the sign-in cookie by itself), then
// refreshes the page so the section shows the new state.
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: the stop switch's button; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function StopSwitchButton({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Sends the new position. Only a plain message from the server is ever shown, never details.
  async function send(next: boolean) {
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/admin/stop-switch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paused: next }),
    }).catch(() => null);
    setBusy(false);
    setConfirming(false);
    if (response?.ok) {
      router.refresh();
      return;
    }
    const body = (await response?.json().catch(() => null)) as { error?: { message?: string } } | null;
    setProblem(body?.error?.message ?? "Couldn't reach the server. Try again.");
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      {!paused && (
        <button type="button" disabled={busy} onClick={() => void send(true)}>
          Pause the worker
        </button>
      )}
      {paused && !confirming && (
        <button type="button" disabled={busy} onClick={() => setConfirming(true)}>
          Resume the worker
        </button>
      )}
      {paused && confirming && (
        <>
          <span className="text-sm">Resume? The worker will be able to save proposals again.</span>
          <button type="button" disabled={busy} onClick={() => void send(false)}>
            Yes, resume
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </>
      )}
      {problem && <span className="text-sm">{problem}</span>}
    </span>
  );
}
