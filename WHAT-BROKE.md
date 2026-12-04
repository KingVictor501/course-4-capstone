# What broke

One line each time something broke or surprised me, newest at the bottom.

- 2026-11-26: Installing the Neon extension in VS Code quietly added a database connection (an MCP server) I hadn't asked for. Turned it off and checked the config was empty.
- 2026-11-26: `next dev` created an AGENTS.md file in the repo on its own. Deleted it and set `agentRules: false` so it stays away.
- 2026-11-28: Logging out of the status page didn't stop a copied sign-in cookie from working; it stays valid until it runs out. Shortened the sign-in from 7 days to 12 hours.
- 2026-11-28: Changing the shop's time zone to Eastern would have left every stored appointment time an hour off. Reloaded both databases (dev and live) after changing it, then checked the times.
- 2026-11-28: The first version of the door's failure log wrote the error message, which can carry the query's values. Changed it to log only the kind of error.
- 2026-11-28: In its first supervised run the worker said the door confirmed a batch size of 5. The door only confirmed the week; the 5 came from my request. Small, but it breaks 'nothing the door didn't confirm'.
- 2026-11-28: After the run, the door kept getting two requests every 5 minutes (all answered 200, no data, no audit line). Looks like Claude Code keeping its connection alive. Not a bug, but only read_week calls are audited, so these show in the general log only.
- 2026-11-29: The worker's allow list denied shell commands, and I saved it in the project folder, so it blocked me as well as the worker and I couldn't commit. Deleted it and put it in a separate clone of the repo that only the scheduled task uses.
- 2026-11-29: After I pointed the task at that clone, the worker found no door and stopped, as it should. The door connection is saved per project folder, so the new folder had none. Copied the connection to the clone.
- 2026-11-29: The door passed one barber's name through as "  ray k. " next to "Ray K.", which could split a barber's counts in two. The door now trims the spaces and fixes the capitals.
- 2026-12-03: When I created the cloud task, no API token appeared, even though the setup said it would be shown once. I generated it afterwards from the task's Edit screen (Generate token) and saved it straight into .env.local.
- 2026-12-03: The cloud task's model picker started on Default (Opus 5.5), and I almost left it. The worker only counts rows and writes a report, so I changed it to Sonnet 5.5.
- 2026-12-03: The first hosted run's report said "I sent a push notification so it reaches Ben", but the worker has no way to send anything and the door shows only its one read. Nothing was sent.
- 2026-12-03: I had the cloud task's notifications turned off by mistake, so no push arrived for the first run. I turned them on afterwards.
- 2026-12-04: Opening the first delivery in a private window showed the status page's sign-in instead of Ben's review. The status page's address had been pasted, not the delivery link (Copy link gave no clear sign it hadn't copied). The link is shown only once, and the page had been reloaded, so I revoked that delivery and made a new one, copying from the box. The button now selects the link and says plainly when it couldn't copy.
- 2026-12-04: In the kill-switch run the worker said it "did call the push-notification tool once" to tell me the run stopped early, though its instructions say it can't notify anyone. The cloud task gives it that tool, so my 2026-12-03 line above was wrong: it can send me a push (only to me, through Claude, never to Ben). Its instructions now tell it not to use it.
- 2026-12-04: Three proposals were refused in that run, but the log said only "refused", not why. I learned one was the worker's own bad punctuation only from its report. The log now names the reason (paused, bad input, no no-show, already proposed, already on deposit) by code.
