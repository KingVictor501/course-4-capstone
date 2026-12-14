// lib/digest/batch-more.ts
// WHAT IT'S FOR: three more weeks of made-up records for Fade Factory, so the shop's data runs up to
// the present: the weeks starting Tue 24 Nov, Tue 1 Dec and Tue 8 Dec 2026 (the last day with
// appointments is Sat 12 Dec; Monday 14 Dec the shop is closed). Everything here is invented, every
// record is marked "sample", and none has a note, a phone number or an email.
//
//   Thursday 26 Nov is Thanksgiving: the shop is closed, so nothing is booked that day.
//   c-001 Andre keeps his every-other-Friday rhythm: his Dec 4 visit is a no-show, his THIRD in 12
//         months, so that week holds a real "third strike" case.
//   c-011 to c-024 are new made-up clients (regulars and one-time walk-ins), each with a steady
//         barber, service and time. Two of them miss one visit (first no-shows, "nothing yet").
// The first batch's clients are left alone on purpose, because each one is there to check one thing:
// c-003 Marco and c-004 Tyler (visit patterns), c-005 Chris (the count mismatch), c-006 Sam (the
// hostile note), and the messy ones. The original batch (lib/digest/batch.ts) is untouched.
// Each record's running no-show count is worked out here, counting the client's no-shows in the 12
// months up to and including that visit, so the worker's count check never fires by accident.
// WHO USES IT: scripts/load-more-weeks.ts (writes it to the database) and lib/digest/batch-more.test.ts.
// WHY THE NAME: more batch records; ".ts" = no screen code.

import { BATCH, type BatchRecord, type BatchStatus } from "./batch";
import { daysBetween, type LocalDate } from "./rules";

// A client's usual barber, service, price and time, shared by all their visits.
type Profile = Pick<BatchRecord, "clientKey" | "clientFirstName" | "barber" | "services" | "serviceCount" | "priceCents" | "time">;

const HAIRCUT = { services: "Haircut", serviceCount: 1, priceCents: 3000 };
const FADE = { services: "Skin fade", serviceCount: 1, priceCents: 3500 };
const CUT_BEARD = { services: "Haircut + Beard trim", serviceCount: 2, priceCents: 6000 };
const TAPER = { services: "Taper fade + Beard trim", serviceCount: 2, priceCents: 5500 };
const FULL = { services: "Haircut + Beard trim + Hot towel", serviceCount: 3, priceCents: 7000 };

const P = {
  andre: { clientKey: "c-001", clientFirstName: "Andre", barber: "Marcus T.", ...TAPER, time: "11:00" },
  isaiah: { clientKey: "c-011", clientFirstName: "Isaiah", barber: "Marcus T.", ...FADE, time: "15:30" },
  ethan: { clientKey: "c-012", clientFirstName: "Ethan", barber: "Dee W.", ...CUT_BEARD, time: "10:30" },
  caleb: { clientKey: "c-013", clientFirstName: "Caleb", barber: "Ray K.", ...FADE, time: "16:00" },
  miles: { clientKey: "c-014", clientFirstName: "Miles", barber: "Marcus T.", ...TAPER, time: "10:00" },
  owen: { clientKey: "c-015", clientFirstName: "Owen", barber: "Ray K.", ...HAIRCUT, time: "09:30" },
  leo: { clientKey: "c-016", clientFirstName: "Leo", barber: "Dee W.", ...FULL, time: "14:00" },
  quinn: { clientKey: "c-017", clientFirstName: "Quinn", barber: "Ray K.", ...FADE, time: "14:00" },
  reese: { clientKey: "c-018", clientFirstName: "Reese", barber: "Marcus T.", ...HAIRCUT, time: "12:30" },
  cole: { clientKey: "c-019", clientFirstName: "Cole", barber: "Dee W.", ...HAIRCUT, time: "14:00" },
  dane: { clientKey: "c-020", clientFirstName: "Dane", barber: "Ray K.", ...FADE, time: "11:00" },
  finn: { clientKey: "c-021", clientFirstName: "Finn", barber: "Dee W.", ...HAIRCUT, time: "11:00" },
  gage: { clientKey: "c-022", clientFirstName: "Gage", barber: "Marcus T.", ...FADE, time: "10:00" },
  hugo: { clientKey: "c-023", clientFirstName: "Hugo", barber: "Ray K.", ...CUT_BEARD, time: "10:00" },
  jude: { clientKey: "c-024", clientFirstName: "Jude", barber: "Ray K.", ...FADE, time: "10:30" },
} satisfies Record<string, Profile>;

// One planned visit: the client, the date, and what happened. (The count is worked out below.)
type Visit = [Profile, LocalDate, BatchStatus];

const VISITS: Visit[] = [
  // Week of Tue 24 Nov (closed Thursday for Thanksgiving)
  [P.owen, "2026-11-24", "completed"],
  [P.isaiah, "2026-11-24", "completed"],
  [P.ethan, "2026-11-25", "completed"],
  [P.cole, "2026-11-25", "completed"],
  [P.dane, "2026-11-27", "completed"],
  [P.leo, "2026-11-27", "completed"],
  [P.miles, "2026-11-28", "completed"],
  [P.reese, "2026-11-28", "completed"],

  // Week of Tue 1 Dec
  [P.isaiah, "2026-12-01", "completed"],
  [P.finn, "2026-12-01", "completed"],
  [P.quinn, "2026-12-02", "no_show"],
  [P.gage, "2026-12-03", "completed"],
  [P.caleb, "2026-12-03", "completed"],
  [P.andre, "2026-12-04", "no_show"],
  [P.hugo, "2026-12-05", "completed"],
  [P.reese, "2026-12-05", "cancelled"],

  // Week of Tue 8 Dec
  [P.owen, "2026-12-08", "completed"],
  [P.isaiah, "2026-12-08", "completed"],
  [P.ethan, "2026-12-09", "completed"],
  [P.quinn, "2026-12-09", "completed"],
  [P.caleb, "2026-12-10", "no_show"],
  [P.jude, "2026-12-11", "completed"],
  [P.leo, "2026-12-11", "completed"],
  [P.miles, "2026-12-12", "completed"],
  [P.reese, "2026-12-12", "completed"],
];

// The client's no-shows in the 12 months up to and including this date, across every visit known
// (the first batch and these), counted as the shop would have recorded it after the visit.
function runningNoShows(clientKey: string, date: LocalDate, everyVisit: Pick<BatchRecord, "clientKey" | "date" | "status">[]): number {
  return everyVisit.filter((v) => v.clientKey === clientKey && v.status === "no_show" && daysBetween(v.date, date) >= 0 && daysBetween(v.date, date) < 365).length;
}

// The new records, oldest first.
export const MORE_BATCH: BatchRecord[] = (() => {
  const planned = VISITS.map(([profile, date, status]) => ({ ...profile, date, status }));
  const known = [...BATCH, ...planned];
  return planned
    .map((p): BatchRecord => ({ key: `${p.clientKey}:${p.date}`, mark: "sample", ...p, noShowCount: runningNoShows(p.clientKey, p.date, known), note: null }))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
})();

// The Tuesday of each week the new records cover.
export const MORE_WEEKS = ["2026-11-24", "2026-12-01", "2026-12-08"] as const;
