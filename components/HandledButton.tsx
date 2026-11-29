// components/HandledButton.tsx
// WHAT IT'S FOR: the Handled button for one rejected proposal on the status page. A click sends
// POST /api/admin/decide with the proposal's ID and "handled" (the browser adds the sign-in cookie
// by itself), then refreshes the page so the item leaves "Needs you". It changes nothing about the client.
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: a button that marks a proposal handled; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HandledButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Sends "handled". Only a plain message from the server is ever shown, never details.
  async function markHandled() {
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/admin/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, decision: "handled" }),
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
      <button type="button" disabled={busy} onClick={() => void markHandled()}>
        Handled
      </button>
      {problem && <span className="text-sm">{problem}</span>}
    </span>
  );
}
