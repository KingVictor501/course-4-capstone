// app/admin/logs/page.tsx
// WHAT IT'S FOR: the log viewer, at /admin/logs: the saved log lines, newest first, filterable by
// level, event, route and time range. Click a line to see its details. Behind the status page
// sign-in: a browser that isn't signed in gets a plain 401 (app/unauthorized.tsx).
// WHO USES IT: the builder, to watch what the app and the worker are doing.
// WHY THE NAME: folder path = URL (/admin/logs).

import type { Metadata } from "next";
import { unauthorized } from "next/navigation";
import LogFilterForm from "@/components/LogFilterForm";
import SiteHeader from "@/components/SiteHeader";
import { isSignedIn } from "@/lib/auth/status-access";
import { searchLogs } from "@/lib/status/data";
import { LOG_RETENTION_DAYS } from "@/lib/logger";
import { LOG_LEVELS, LOG_RANGES, logTime, parseLogFilters } from "@/lib/status/rules";

export const metadata: Metadata = { title: "Logs", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const LEVEL_STYLE: Record<string, string> = {
  debug: "text-text-muted",
  info: "text-text",
  warn: "font-semibold text-level-warn",
  error: "font-semibold text-level-error",
};

export default async function LogsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Only a signed-in browser sees the logs. This check runs before anything is read.
  if (!(await isSignedIn())) unauthorized();

  const filters = parseLogFilters(await searchParams);
  const rows = await searchLogs(filters);

  return (
    <>
      <SiteHeader />
      <main className="!max-w-6xl">
        <h1 className="!mt-2">Logs</h1>

        <LogFilterForm
          level={filters.level ?? ""}
          event={filters.event ?? ""}
          route={filters.route ?? ""}
          range={filters.range}
          hideDebug={filters.hideDebug}
          levels={LOG_LEVELS}
          ranges={Object.entries(LOG_RANGES).map(([key, r]) => ({ key, label: r.label }))}
        />

        <p className="text-sm">
          {rows.length === 200 ? "Newest 200 lines" : `${rows.length} ${rows.length === 1 ? "line" : "lines"}`} · newest first, in shop time (Eastern). Logs are kept {LOG_RETENTION_DAYS} days.
        </p>

        {rows.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-3">No log lines match. Try a longer time range or fewer filters.</p>
        ) : (
          <ul className="!list-none !p-0 grid gap-1">
            {rows.map((r) => (
              <li key={r.id} className="rounded border border-border bg-bg">
                <details>
                  <summary className="flex cursor-pointer flex-wrap gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="font-mono text-xs text-text-muted">{logTime(r.ts)}</span>
                    <span className={`w-12 uppercase ${LEVEL_STYLE[r.level] ?? ""}`}>{r.level}</span>
                    <span className="font-mono text-text">{r.event}</span>
                    {r.route && <span className="font-mono text-text-muted">{r.route}</span>}
                  </summary>
                  {/* JSON shown as plain text; React escapes it, so nothing in a log line can run. */}
                  <pre className="!m-0 overflow-x-auto border-t border-border bg-surface px-3 py-2 text-xs">
                    {JSON.stringify({ requestId: r.requestId, details: r.details }, null, 2)}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
