# What broke

One line each time something broke or surprised me, newest at the bottom.

- 2026-11-26: Installing the Neon extension in VS Code quietly added a database connection (an MCP server) I hadn't asked for. Turned it off and checked the config was empty.
- 2026-11-26: `next dev` created an AGENTS.md file in the repo on its own. Deleted it and set `agentRules: false` so it stays away.
- 2026-11-28: Logging out of the status page didn't stop a copied sign-in cookie from working; it stays valid until it runs out. Shortened the sign-in from 7 days to 12 hours.
- 2026-11-28: Changing the shop's time zone to Eastern would have left every stored appointment time an hour off. Reloaded both databases (dev and live) after changing it, then checked the times.
- 2026-11-28: The first version of the door's failure log wrote the error message, which can carry the query's values. Changed it to log only the kind of error.
- 2026-11-28: In its first supervised run the worker said the door confirmed a batch size of 5. The door only confirmed the week; the 5 came from my request. Small, but it breaks 'nothing the door didn't confirm'.
- 2026-11-28: After the run, the door kept getting two requests every 5 minutes (all answered 200, no data, no audit line). Looks like Claude Code keeping its connection alive. Not a bug, but only read_week calls are audited, so these show in the general log only.
