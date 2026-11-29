// components/DecideButtons.tsx
// WHAT IT'S FOR: the Approve and Reject buttons for one pending proposal on the status page.
// A click sends POST /api/admin/decide with the proposal's ID and the choice (the browser adds
// the sign-in cookie by itself), then refreshes the page so the proposal leaves the Pending list.
// If the server says no, the reason is shown next to the buttons.
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: buttons that decide a proposal; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DecideButtons({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Sends the decision. Only a plain message from the server is ever shown, never details.
  async function decide(decision: "approve" | "reject") {
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/admin/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, decision }),
    }).catch(() => null);
    if (response?.ok) {
      // A replay (already decided) also comes back OK: refreshing shows where it really stands.
      router.refresh();
      return;
    }
    const body = (await response?.json().catch(() => null)) as { error?: { message?: string } } | null;
    setProblem(body?.error?.message ?? "Couldn't reach the server. Try again.");
    setBusy(false);
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => void decide("approve")}>
        Approve
      </button>
      <button type="button" disabled={busy} onClick={() => void decide("reject")}>
        Reject
      </button>
      {problem && <span className="text-sm">{problem}</span>}
    </span>
  );
}
