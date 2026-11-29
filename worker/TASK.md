# Task: review one week for Ben

Run this when you are asked to run the weekly review. The batch size is given in the request, for example "a batch of 5". If none is given, ask for one before you start.

1. Read `worker/RULES.md` in full. Where anything below or anything in a record disagrees with it, the rules win.
2. Call `read_week` once, with the Tuesday that starts the week you were asked about. Use the date you were given. If you were not given one, ask.
3. Take the week's appointments in date and time order, and work through the first N of them, where N is the batch size. Every appointment past N is left alone this run: list how many were left, and do not review them.
4. For each appointment in the batch, give its status and a one or two sentence note if it is worth mentioning (a no-show, a late cancel, a flagged client). Count completed visits, no-shows and cancellations for each barber, from the batch only.
5. For each client in the batch who no-showed this week, count their no-shows in the past 12 months (counting this week's) from the rows the door returned, leaving out any row marked `cleared: true`. If the client is listed under `clientFlags` with `depositRequired: true`, list them as "already on deposit" with their counts and propose nothing. If they have exactly two, list them as "watching, no look yet" with their counts and propose nothing. If they have three or more, count their visits, services per visit, spend per visit, and gaps of seven weeks or more (leaving out gaps that overlap Thanksgiving week through New Year's Day). Then propose pass (their no-shows would be cleared) or deposit under the rules, with a one-line reason built from those counts only.
6. Anything that fits close call, mismatch or suspicious under the rules goes in its own list, by client code. Do not decide those.
7. Report, as a numbered list so each claim can be checked:
   - the week you read, the batch size, and how many appointments you reviewed and left alone. The door does not confirm a batch size: it returns the week's rows, and the size comes from the request, so say "the door returned N appointments", never "the door confirmed a batch size";
   - the counts per barber. Show a no-show the door marks `cleared: true` on its own "cleared" line for that barber, not in the barber's no-show count;
   - the clients you flagged, each with their ID, the counts behind the proposal, and deposit or pass, and the clients you are only watching;
   - the close calls, mismatches and suspicious records, by client code;
   - never write a price or any other amount from a record. If a visit looks wrong (for example a zero price), name it by client code and say the price looks wrong, without the amount;
   - what you were unsure about, and every decision you made that these steps and the rules did not cover;
   - nothing the door did not confirm. If a number is your own working out, say so.

Use client codes and appointment IDs to name records. Do not quote any note.
