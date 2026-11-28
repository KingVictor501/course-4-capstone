// app/admin/status/page.tsx
// WHAT IT'S FOR: the status page, at /admin/status. Behind the sign-in, it shows:
//   Worker activity  the newest audit lines: who touched the door, what, when, how many rows
//   Records          how many records carry each mark, how many the worker can read, and the
//                    planted test record, so you can see the test record is there and is NOT read
// A browser that isn't signed in gets a plain 401 (app/unauthorized.tsx) before anything is read.
// WHO USES IT: the builder.
// WHY THE NAME: folder path = URL (/admin/status).
//
// PRIVACY: shows who, what, when and how many; and for the test record only an ID, mark, date,
// status and client code. Never a name, price or note.

import type { Metadata } from "next";
import Link from "next/link";
import { unauthorized } from "next/navigation";
import { isSignedIn } from "@/lib/auth/status-access";
import { recentAudit, recordsSummary } from "@/lib/status/data";
import { auditDay, formatAuditLine } from "@/lib/status/rules";

export const metadata: Metadata = { title: "Status", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function StatusPage() {
  // The sign-in check comes first. Nothing below runs, and nothing is read, without it.
  if (!(await isSignedIn())) unauthorized();

  const [lines, records] = await Promise.all([recentAudit(), recordsSummary()]);

  return (
    <main className="!max-w-4xl">
      <h1 className="!mt-2">Status</h1>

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
  );
}
