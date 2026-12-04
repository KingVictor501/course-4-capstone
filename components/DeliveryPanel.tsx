// components/DeliveryPanel.tsx
// WHAT IT'S FOR: the "Make a delivery (dry run)" form on the status page. I pick a week (it starts
// on the most recent week that has ended) and press the button. It sends POST /api/admin/deliver
// (the browser adds the sign-in cookie by itself) and shows the delivery's private link ONCE, with
// a Copy button. The link is kept only in this page's memory: leaving or reloading the page drops it,
// and the server can never show it again (it stores only the key's fingerprint).
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: the panel that makes a delivery; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeliveryPanel({ defaultWeek }: { defaultWeek: string }) {
  const router = useRouter();
  const [week, setWeek] = useState(defaultWeek);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Asks the server to make the delivery. Only a plain message from the server is ever shown.
  async function make() {
    setBusy(true);
    setProblem(null);
    setLink(null);
    setCopied(false);
    const response = await fetch("/api/admin/deliver", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "make", weekStart: week }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { link?: string | null; error?: { message?: string } } | null;
    setBusy(false);
    if (response?.ok) {
      if (body?.link) setLink(body.link);
      else setProblem("The delivery was made, but this site's address (APP_URL) isn't set, so no link could be built.");
      // Show the new delivery in the list below.
      router.refresh();
      return;
    }
    setProblem(body?.error?.message ?? "Couldn't reach the server. Try again.");
  }

  // Copies the link to the clipboard, so it never has to be typed or pasted into a chat by hand.
  async function copy() {
    if (!link) return;
    const ok = await navigator.clipboard.writeText(link).then(() => true, () => false);
    setCopied(ok);
    if (!ok) setProblem("Couldn't copy. Select the link and copy it yourself.");
  }

  return (
    <div className="grid gap-2 rounded-lg border border-border bg-surface p-3">
      <span className="flex flex-wrap items-center gap-2">
        <label htmlFor="delivery-week">Week starting (a Tuesday)</label>
        <input id="delivery-week" type="date" value={week} onChange={(e) => setWeek(e.target.value)} disabled={busy} />
        <button type="button" disabled={busy || week === ""} onClick={() => void make()}>
          Make a delivery (dry run)
        </button>
      </span>
      {problem && <span className="text-sm">{problem}</span>}
      {link && (
        <div className="grid gap-2 text-sm">
          <span>
            <strong>Made. This link is shown once.</strong> Anyone who has it can open this one delivery until it expires or you
            revoke it. Open it in a private window to check it. Don&apos;t paste it into Discord or a chat.
          </span>
          <input type="text" readOnly value={link} aria-label="The delivery's private link" onFocus={(e) => e.target.select()} className="font-mono" />
          <span className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void copy()}>
              Copy link
            </button>
            {copied && <span>Copied.</span>}
          </span>
        </div>
      )}
    </div>
  );
}
