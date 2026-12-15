// components/LogFilterForm.tsx
// WHAT IT'S FOR: the filter row at the top of the log viewer. Picking a Level or a Time sends the
// filter at once; Event and Route still wait for the Filter button.
// WHO USES IT: app/admin/logs/page.tsx.
// WHY THE NAME: it is the form for the log filters.

"use client";

import { useRef } from "react";

type Props = {
  level: string;
  event: string;
  route: string;
  range: string;
  hideDebug: boolean;
  levels: readonly string[];
  ranges: { key: string; label: string }[];
};

// One shared size so the dropdowns, the text boxes and the button line up.
const CONTROL = "h-10 w-full !py-0";

export default function LogFilterForm({ level, event, route, range, hideDebug, levels, ranges }: Props) {
  const formRef = useRef<HTMLFormElement>(null);

  // Sends the form the same way the Filter button would (a normal GET, so the page reloads).
  function submitNow() {
    formRef.current?.requestSubmit();
  }

  return (
    <form
      ref={formRef}
      method="get"
      className="grid gap-2 rounded-lg border border-border bg-surface p-3 sm:grid-cols-[1fr_1.5fr_1.5fr_1fr_auto] sm:items-end"
    >
      <label className="flex flex-col gap-1">
        <span>Level</span>
        <select name="level" defaultValue={level} onChange={submitNow} className={CONTROL}>
          <option value="">Any</option>
          {levels.map((l) => (
            <option key={l} value={l}>
              {l[0]!.toUpperCase() + l.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span>Event</span>
        <input name="event" defaultValue={event} placeholder="request_failed" className={CONTROL} />
      </label>
      <label className="flex flex-col gap-1">
        <span>Route</span>
        <input name="route" defaultValue={route} placeholder="/api/mcp" className={CONTROL} />
      </label>
      <label className="flex flex-col gap-1">
        <span>Time</span>
        <select name="range" defaultValue={range} onChange={submitNow} className={CONTROL}>
          {ranges.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="h-10 !py-0 sm:px-6">
        Filter
      </button>
      <label className="flex items-center gap-2 text-sm sm:col-span-5">
        <input type="checkbox" name="debug" value="1" defaultChecked={!hideDebug} />
        <span>Include debug</span>
      </label>
    </form>
  );
}
