// components/DeliveryPanel.tsx
// WHAT IT'S FOR: the "Make a delivery (dry run)" form on the status page. I pick a week (it starts
// on the most recent week that has ended) and press the button. It sends POST /api/admin/deliver
// (the browser adds the sign-in cookie by itself) and shows the delivery's private link ONCE, with
// a Copy button. The link is kept only in this page's memory: leaving or reloading the page drops it,
// and the server can never show it again (it stores only the key's fingerprint).
// Copying: the button always selects the whole link first, then tries to copy it. If the browser
// won't let the page copy (Safari sometimes refuses), it says so plainly and leaves the link
// selected for Cmd+C, so an old clipboard is never pasted by mistake.
// A tick-box marks the delivery as MY OWN TEST ("test"): its taps are mine, not Ben's, and every log
// line about it says so.
// WHO USES IT: app/admin/status/page.tsx.
// WHY THE NAME: the panel that makes a delivery; ".tsx" = screen code.

"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export default function DeliveryPanel({ defaultWeek }: { defaultWeek: string }) {
  const router = useRouter();
  const [week, setWeek] = useState(defaultWeek);
  const [isTest, setIsTest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  // The box holding the link, so the button can select it.
  const linkBox = useRef<HTMLInputElement>(null);

  // Asks the server to make the delivery. Only a plain message from the server is ever shown.
  async function make() {
    setBusy(true);
    setProblem(null);
    setLink(null);
    setCopied(null);
    const response = await fetch("/api/admin/deliver", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "make", weekStart: week, test: isTest }),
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

  // Selects the whole link, then copies it to the clipboard. Says plainly whether that worked.
  async function copy() {
    if (!link) return;
    linkBox.current?.focus();
    linkBox.current?.select();
    // Some browsers have no clipboard access for the page at all; treat that as "couldn't copy".
    const ok = navigator.clipboard ? await navigator.clipboard.writeText(link).then(() => true, () => false) : false;
    setCopied(ok ? "yes" : "no");
  }

  return (
    <div className="grid gap-2 rounded-lg border border-border bg-surface p-3">
      <span className="flex flex-wrap items-center gap-2">
        <label htmlFor="delivery-week">Week starting (a Tuesday)</label>
        <input id="delivery-week" type="date" value={week} onChange={(e) => setWeek(e.target.value)} disabled={busy} />
        <button type="button" disabled={busy || week === ""} onClick={() => void make()}>
          Make a delivery (dry run)
        </button>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={isTest} onChange={(e) => setIsTest(e.target.checked)} disabled={busy} />
          This is a test (my own taps, not Ben&apos;s)
        </label>
      </span>
      {problem && <span className="text-sm">{problem}</span>}
      {link && (
        <div className="grid gap-2 text-sm">
          <span>
            <strong>Made. This link is shown once.</strong> Anyone who has it can open this one delivery until it expires or you
            revoke it. Open it in a private window to check it. Don&apos;t paste it into Discord or a chat.
          </span>
          <span>Copy it before you leave or reload this page: it can&apos;t be shown again (Revoke it and make a new one if it&apos;s lost).</span>
          <input ref={linkBox} type="text" readOnly value={link} aria-label="The delivery's private link" onFocus={(e) => e.target.select()} className="font-mono" />
          <span className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void copy()}>
              Copy link
            </button>
            {copied === "yes" && <span>Copied. In a private window, right-click the address bar and choose Paste and Go.</span>}
            {copied === "no" && (
              <span>
                <strong>Not copied:</strong> this browser blocked it. The link is selected above: press Cmd+C (Ctrl+C) to copy it yourself.
              </span>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
