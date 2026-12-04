// components/RevokeDeliveryButton.tsx
// WHAT IT'S FOR: the Revoke button for one delivery on the status page. A click sends POST
// /api/admin/deliver with the delivery's ID and "revoke" (the browser adds the sign-in cookie by
// itself), then refreshes the page. From then on that delivery's link opens nothing. It can't be undone.
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: a button that revokes a delivery's link; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RevokeDeliveryButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Sends "revoke". Only a plain message from the server is ever shown, never details.
  async function revoke() {
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/admin/deliver", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "revoke", id }),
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
      <button type="button" disabled={busy} onClick={() => void revoke()}>
        Revoke
      </button>
      {problem && <span className="text-sm">{problem}</span>}
    </span>
  );
}
