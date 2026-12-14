// components/DeliveryView.tsx
// WHAT IT'S FOR: shows Ben his weekly review. Runs in the browser: it reads the link's key from
// after the "#" in the address (the server never sees that part), sends it in the BODY of one
// request to /api/delivery/open, and shows the review that comes back. Everything is plain text
// that React escapes: no HTML from the server is ever inserted as HTML.
// What Ben sees: a "dry run" banner, then the disclosure line (who made this and what it can't do),
// then the week, the summary, each barber's counts, and every listed
// client with where they stand, a folded "How this review is made" picture, then the two answer
// buttons (components/DeliveryAnswer.tsx). The picture is a plain file shown as an image
// (public/how-it-works.svg), never inserted as code, so nothing in it can run.
// Never a note, price or spend (the server never sends any).
// WHO USES IT: app/d/page.tsx.
// WHY THE NAME: the view of one delivery; ".tsx" = screen code.

"use client";

import { useEffect, useState } from "react";
import DeliveryAnswer from "@/components/DeliveryAnswer";
import { noShowWords, type ClientStanding, type DeliveryContent } from "@/lib/delivery/build";

// What the page is showing right now.
type View = { kind: "loading" } | { kind: "closed"; message: string } | { kind: "open"; content: DeliveryContent; disclosure: string };

// What the page says when a link opens nothing (the same words the server uses).
const NOTHING = "This link doesn't open anything. It may have expired or been revoked.";

// Where a client stands, in plain words for Ben.
const STANDING: Record<ClientStanding, string> = {
  watching: "Watching: at the strike line, no look yet",
  needs_look: "Past the strike line: waiting for a look",
  proposed: "Call proposed, waiting for a yes",
  approved: "Call approved",
  turned_down: "Call turned down, being handled by hand",
};

// "Nov 17" from "2026-11-17", read as a calendar date (no time zone shift).
function shortDate(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(Date.UTC(y, m - 1, day)));
}

export default function DeliveryView() {
  const [view, setView] = useState<View>({ kind: "loading" });

  // Once, when the page opens: read the key from after "#" and ask for the delivery.
  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (token === "") {
      setView({ kind: "closed", message: NOTHING });
      return;
    }
    void (async () => {
      const response = await fetch("/api/delivery/open", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      }).catch(() => null);
      const body = (await response?.json().catch(() => null)) as { delivery?: DeliveryContent; disclosure?: string; error?: { message?: string } } | null;
      if (response?.ok && body?.delivery) setView({ kind: "open", content: body.delivery, disclosure: body.disclosure ?? "" });
      else setView({ kind: "closed", message: body?.error?.message ?? (response ? NOTHING : "Couldn't reach the server. Try again.") });
    })();
  }, []);

  if (view.kind === "loading") return <p>Opening your review…</p>;
  if (view.kind === "closed") return <p className="rounded-lg border border-border bg-surface p-3">{view.message}</p>;

  const c = view.content;
  return (
    <>
      <p className="rounded-lg border border-border bg-surface p-3 text-sm">
        <strong>Dry run.</strong> This review was made as a rehearsal and was not sent to anyone. Everyone in it is made up.
      </p>
      {/* The disclosure line: plain text from the server (built from one setting), shown above the review. */}
      {view.disclosure !== "" && <p className="rounded-lg border border-border bg-surface p-3">{view.disclosure}</p>}
      <h1 className="!mb-1">Your weekly review</h1>
      <p className="!mt-0">
        Fade Factory, week of {shortDate(c.week.from)} to {shortDate(c.week.to)}
      </p>
      <p>{c.summary}</p>

      <h2>Each barber&apos;s week</h2>
      <ul className="!list-none !p-0 grid gap-1">
        {c.barbers.map((b) => (
          <li key={b.barber} className="rounded border border-border bg-bg px-3 py-2 text-sm">
            <strong>{b.barber}</strong>: {b.completed} completed · {b.noShows} no-shows · {b.cleared} cleared · {b.cancelled} cancelled ·{" "}
            {b.waiting} still waiting
          </li>
        ))}
      </ul>

      <h2>Clients to know about</h2>
      {c.clients.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-3">No client is at the strike line this week.</p>
      ) : (
        <ul className="!list-none !p-0 grid gap-1">
          {c.clients.map((x) => (
            <li key={x.clientKey} className="rounded border border-border bg-bg px-3 py-2 text-sm">
              <strong>{x.firstName || "(no name)"}</strong> <span className="font-mono">{x.clientKey}</span> · {noShowWords(x)} ·{" "}
              {STANDING[x.standing]}
              {x.call ? ` (${x.call.replace("_", " ")})` : ""}
              {x.onDeposit ? " · on deposit" : ""}
            </li>
          ))}
        </ul>
      )}

      {c.withheld > 0 && (
        <p className="text-sm">
          {c.withheld === 1 ? "1 record had its" : `${c.withheld} records had their`} text withheld because it read like instructions. A
          person is checking {c.withheld === 1 ? "it" : "them"}.
        </p>
      )}
      <details className="rounded-lg border border-border bg-surface p-3">
        <summary className="cursor-pointer font-semibold">How this review is made</summary>
        {/* A plain picture, folded away so it doesn't push the answer buttons down a phone screen. */}
        <img
          src="/how-it-works.svg"
          alt="How the weekly review is made, in five steps: the week's appointments come in; an AI worker reads the week and suggests a deposit, or a pass for a regular, or sets aside anything that looks off; Doc checks every suggestion, and nothing changes without Doc's yes; the review reaches you on your private page, put together from the week's records and where each suggestion stands, and checked by Doc first; you can tap Looks right or Fix this, and your answer changes nothing by itself."
          width={600}
          height={976}
          className="mx-auto mt-2 h-auto w-full max-w-[600px]"
        />
      </details>
      <DeliveryAnswer />
      <p className="text-sm text-text-muted">This link is private to you. Please don&apos;t forward it.</p>
    </>
  );
}
