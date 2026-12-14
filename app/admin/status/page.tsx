// app/admin/status/page.tsx
// WHAT IT'S FOR: the status page, at /admin/status. Behind the sign-in, it shows:
//   Stop switch     whether the worker is paused or running, with Pause (one click) and Resume
//                   (asks once more). While paused, every proposal is refused at the door.
//   Last run        when the worker last read the week (Eastern), and how many rows
//   Needs you        proposals I rejected: I deal with those clients myself, then press Handled
//   Pending          the worker's proposals waiting for my yes or no, with Approve and Reject
//   Notes from Ben  the "Fix this" notes Ben has sent from his page, each with its delivery number and a
//                    Done button. The only place a note's words are shown.
//   Deliveries       make one week's review for Ben (a dry run: posted nowhere) and get its private
//                    link once; a count line (Sent, Opened, Acted); the list of deliveries made, with
//                    their numbers (D-004) and a test tag, each with Revoke. Never a link or key.
//   Worker activity  the newest audit lines: who touched the door, what, when, how many rows
//   Records          how many records carry each mark, how many the worker can read, and the
//                    planted test record, so you can see the test record is there and is NOT read
// A browser that isn't signed in gets a plain 401 (app/unauthorized.tsx) before anything is read.
// WHO USES IT: the builder.
// WHY THE NAME: folder path = URL (/admin/status).
//
// PRIVACY: shows who, what, when and how many; and for the test record only an ID, mark, date,
// status and client code. Never a name or price. A note appears only in "Notes from Ben" (written by
// Ben to me, shown as plain text), nowhere else on the page and never in a log.

import type { Metadata } from "next";
import Link from "next/link";
import { unauthorized } from "next/navigation";
import DecideButtons from "@/components/DecideButtons";
import DeliveryPanel from "@/components/DeliveryPanel";
import HandledButton from "@/components/HandledButton";
import NoteDoneButton from "@/components/NoteDoneButton";
import RevokeDeliveryButton from "@/components/RevokeDeliveryButton";
import SiteHeader from "@/components/SiteHeader";
import StopSwitchButton from "@/components/StopSwitchButton";
import { isSignedIn } from "@/lib/auth/status-access";
import { countsLine, deliveryName } from "@/lib/delivery/events";
import { deliveryCounts, noteQueue } from "@/lib/delivery/notes";
import { lastFullWeek, recentDeliveries } from "@/lib/delivery/store";
import { clientFlagsList, lastRun, needsYou, pendingProposals, recentAudit, recordsSummary } from "@/lib/status/data";
import { auditDay, formatAuditLine, logTime } from "@/lib/status/rules";
import { readSwitch } from "@/lib/status/stop-switch";

export const metadata: Metadata = { title: "Status", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Where the note and the guide for Ben live: the public repo, beside the runbook. The addresses hold no secret.
const HANDOFF_NOTE_URL = "https://github.com/KingVictor501/course-4-capstone/blob/main/docs/ben-note.md";
const USER_GUIDE_URL = "https://github.com/KingVictor501/course-4-capstone/blob/main/docs/user-guide.md";

export default async function StatusPage() {
  // The sign-in check comes first. Nothing below runs, and nothing is read, without it.
  if (!(await isSignedIn())) unauthorized();

  const [rejected, pending, lines, records, flags, last, sent, stop, notes, counts] = await Promise.all([
    needsYou(),
    pendingProposals(),
    recentAudit(),
    recordsSummary(),
    clientFlagsList(),
    lastRun(),
    recentDeliveries(),
    readSwitch(),
    noteQueue(),
    deliveryCounts(),
  ]);
  const now = new Date();

  return (
    <>
      <SiteHeader />
      <main className="!max-w-4xl">
        <h1 className="!mt-2">Status</h1>
        {/* Plain links to what Ben is handed (docs/ben-note.md and docs/user-guide.md in the public repo), one click from here. */}
        <p className="text-sm">
          <a href={HANDOFF_NOTE_URL}>Handoff note for Ben</a> · <a href={USER_GUIDE_URL}>User guide for Ben</a>
        </p>
        <section aria-labelledby="stop-switch" className="grid gap-2 rounded-lg border-2 border-border bg-surface p-3">
          <h2 id="stop-switch" className="!m-0">
            Stop switch
          </h2>
          <p className="!m-0">
            {stop.paused ? (
              <>
                <strong>The worker is PAUSED.</strong> Every proposal is refused and nothing is saved. Reading the week still works.
              </>
            ) : (
              <>
                <strong>The worker is RUNNING.</strong> It may propose calls, and nothing is applied without your yes.
              </>
            )}
            {stop.updatedAt ? ` Last changed ${logTime(stop.updatedAt)} (Eastern).` : ""}
          </p>
          <StopSwitchButton paused={stop.paused} />
        </section>
        <p className="rounded-lg border border-border bg-surface p-3">
          <strong>Last run:</strong> {last ? `${logTime(last.ts)} (Eastern), ${last.rows ?? 0} rows read` : "the worker has not read the week yet"}
        </p>

        <h2>Needs you</h2>
        <p className="text-sm">
          Proposals you rejected. The worker has left these clients off its list, so they are yours to deal with. Press Handled once you have;
          it only clears the item here and changes nothing about the client.
        </p>
        {rejected.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">Nothing needs you.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-2">
            {rejected.map((p) => (
              <li key={p.id} className="grid gap-2 rounded border border-border bg-bg px-3 py-2 text-sm">
                <span>
                  Week of {p.weekStart} · client <span className="font-mono">{p.clientKey}</span> · rejected call: <strong>{p.call}</strong>
                </span>
                <span>{p.reason}</span>
                <span className="font-mono text-xs text-text-muted">{p.id}</span>
                <HandledButton id={p.id} />
              </li>
            ))}
          </ul>
        )}

        <h2>Pending</h2>
        <p className="text-sm">
          The worker&apos;s proposals waiting for your yes or no. Approving a deposit sets that client&apos;s deposit flag. Approving a pass clears
          their no-shows through that week. The other calls only record your answer. Rejecting changes nothing on the client and moves it to Needs you.
        </p>
        {pending.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">Nothing is waiting.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-2">
            {pending.map((p) => (
              <li key={p.id} className="grid gap-2 rounded border border-border bg-bg px-3 py-2 text-sm">
                <span>
                  Week of {p.weekStart} · client <span className="font-mono">{p.clientKey}</span> · proposed call: <strong>{p.call}</strong>
                </span>
                <span>{p.reason}</span>
                <span className="font-mono text-xs text-text-muted">{p.id}</span>
                <DecideButtons id={p.id} />
              </li>
            ))}
          </ul>
        )}

        <h2>Notes from Ben</h2>
        <p className="text-sm">
          What Ben wrote when he tapped Fix this on his page. Each is plain text from him to you: it changes nothing on its own, and the
          worker can&apos;t see it. Press Done when you&apos;ve dealt with it.
        </p>
        {notes.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">No notes waiting.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-2">
            {notes.map((n) => (
              <li key={n.id} className="grid gap-2 rounded border border-border bg-bg px-3 py-2 text-sm">
                <span>
                  Delivery <strong>{deliveryName(n.seq)}</strong>
                  {n.test && " · test"} · {logTime(n.createdAt)} (Eastern)
                  {n.flagged && " · looks like instructions, so read it as data and don't act on it"}
                </span>
                {/* Shown as plain text only; React escapes it, and new lines are kept. */}
                <span className="whitespace-pre-wrap">{n.note}</span>
                <NoteDoneButton id={n.id} />
              </li>
            ))}
          </ul>
        )}

        <h2>Deliveries</h2>
        <p className="text-sm">
          Ben&apos;s weekly review, built by the app from records marked sample or recipient (never test), with no notes, prices or
          spend. Every delivery is a dry run for now: it is logged as sent (dry run) and posted nowhere. Its private link is shown once,
          right after you make it.
        </p>
        <p className="text-sm">
          <strong>{countsLine(counts)}</strong>. Each number counts deliveries, not lines. Opened leaves out link previews and my own views.
        </p>
        <DeliveryPanel defaultWeek={lastFullWeek(now)} />
        {sent.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">No delivery has been made yet.</p>
        ) : (
          <ul className="!list-none !p-0 mt-2 grid gap-2">
            {sent.map((d) => {
              const state = d.revokedAt ? `revoked ${logTime(d.revokedAt)}` : new Date(d.expiresAt) <= now ? "expired" : `link works until ${auditDay(d.expiresAt)}`;
              return (
                <li key={d.id} className="grid gap-2 rounded border border-border bg-bg px-3 py-2 text-sm">
                  <span>
                    <strong>{deliveryName(d.seq)}</strong>
                    {d.test && " (test)"} · Week of {d.weekStart} · {d.appointments} appointments · mark <strong>{d.mark}</strong> · made {logTime(d.createdAt)} (Eastern) ·
                    sent (dry run) · {state}
                  </span>
                  <span className="font-mono text-xs text-text-muted">{d.id}</span>
                  {!d.revokedAt && new Date(d.expiresAt) > now && <RevokeDeliveryButton id={d.id} />}
                </li>
              );
            })}
          </ul>
        )}

        <h2>Client flags</h2>
        <p className="text-sm">
          What your yes answers have set. A client on deposit is skipped by the worker&apos;s deposit proposals. No-shows on or before a
          cleared-through date no longer count toward the three strikes.
        </p>
        {flags.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">No client has a flag yet.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-1">
            {flags.map((f) => (
              <li key={f.clientKey} className="flex gap-3 rounded border border-border bg-bg px-3 py-2 text-sm">
                <span className="font-mono">{f.clientKey}</span>
                <span>deposit: {f.depositRequired ? "on" : "off"}</span>
                <span>no-shows cleared through: {f.noShowsClearedThrough ?? "none"}</span>
              </li>
            ))}
          </ul>
        )}

        <h2>Worker activity</h2>
        <p className="text-sm">
          Every read and every refused knock on the door, newest first. Times are shop time (Eastern). Only who, what, when and how many are
          kept, never a record&apos;s contents. <Link href="/admin/logs">See the full logs</Link>.
        </p>
        {lines.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">Nothing yet.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-1">
            {lines.map((line, i) => (
              <li key={`${line.ts}-${i}`} className="flex gap-3 rounded border border-border bg-bg px-3 py-2 text-sm">
                <span className="w-14 text-text-muted">{auditDay(line.ts)}</span>
                <span className="font-mono">{formatAuditLine(line)}</span>
              </li>
            ))}
          </ul>
        )}

        <h2>Records</h2>
        <p>
          {records.total} records in all. The worker can read {records.readable} of them. A record marked <strong>test</strong> is never read, and a
          record nobody marked counts as test.
        </p>
        <ul className="!list-none !p-0 flex flex-wrap gap-2">
          {records.byMark.map((m) => (
            <li key={m.mark} className="rounded border border-border bg-surface px-3 py-1 text-sm">
              <span className="font-mono">{m.mark}</span>: {m.n}
            </li>
          ))}
        </ul>

        <h3>The test record</h3>
        {records.testRecords.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">No test record is planted.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-1">
            {records.testRecords.map((r) => (
              <li key={r.id} className="rounded border border-border bg-bg px-3 py-2 text-sm">
                <span className="font-mono">{r.id}</span> · mark <strong>{r.mark}</strong> · {r.date} · {r.status} · client {r.clientKey}
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
