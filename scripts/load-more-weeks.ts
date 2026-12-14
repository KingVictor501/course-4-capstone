// scripts/load-more-weeks.ts
// WHAT IT'S FOR: writes the three extra weeks of made-up records (lib/digest/batch-more.ts) into the
// database. It only ever ADDS: each record has a fixed ID, and a record already there is left exactly
// as it is (never updated), so running it twice adds nothing and no existing record can change.
//   npm run batch:more            writes them
//   npm run batch:more -- --dry   only says how many it would add, and writes nothing
// WHO USES IT: me, the builder. It uses whatever DATABASE_URL is set (.env.local on my computer). To
// load the live database, run it with the live settings file. It never prints the connection string
// or a record; the one audit line says what, who and how many.
// WHY THE NAME: a one-off command-line script that loads the extra weeks; ".ts" = no screen code.

import { getDb } from "../lib/db/client";
import { appointments, audit } from "../lib/db/schema";
import { recordId, startsAt } from "../lib/digest/batch";
import { MORE_BATCH } from "../lib/digest/batch-more";
import { log } from "../lib/logger";

// Load .env.local for local runs (built into Node). Does not overwrite variables already set.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local. getDb() will stop with "DATABASE_URL is not set" if nothing else set it.
}

async function main(): Promise<void> {
  const dry = process.argv.includes("--dry");
  // A last safety net: only made-up records marked sample may go in.
  if (MORE_BATCH.some((r) => r.mark !== "sample")) throw new Error("only records marked sample may be loaded");

  const rows = MORE_BATCH.map((r) => ({
    id: recordId(r.key),
    mark: r.mark,
    startsAt: startsAt(r),
    barber: r.barber,
    clientKey: r.clientKey,
    clientFirstName: r.clientFirstName,
    services: r.services,
    serviceCount: r.serviceCount,
    priceCents: r.priceCents,
    status: r.status,
    noShowCount: r.noShowCount,
    note: r.note,
  }));

  if (dry) {
    log.info("more_weeks_dry_run", { records: rows.length });
    console.log(`dry run: ${rows.length} records planned, nothing written`);
    return;
  }

  // "On conflict do nothing": a record already there is never touched.
  const added = await getDb().insert(appointments).values(rows).onConflictDoNothing().returning({ id: appointments.id });
  await getDb().insert(audit).values({ actor: "builder", action: "load-sample-weeks", rows: added.length });
  log.info("more_weeks_loaded", { planned: rows.length, added: added.length });
  console.log(`planned ${rows.length}, added ${added.length}, already there ${rows.length - added.length}`);
}

main().catch((err: unknown) => {
  log.error("more_weeks_load_failed", { message: err instanceof Error ? err.message : "unknown error" });
  process.exitCode = 1;
});
