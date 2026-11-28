// app/api/mcp/route.ts
// WHAT IT'S FOR: the app's one door for workers, at <live address>/api/mcp. A worker connects
// here with the door's key (MCP_API_KEY) and gets the abilities listed in lib/mcp/door.ts.
// WHO USES IT: MCP clients such as Claude Code. Not linked from any page.
// WHY THE NAME: folder path = URL (app/api/mcp -> /api/mcp); "route.ts" is the Next.js name
// for an API route file.
//
// ORDER MATTERS. Every request goes through these steps, in this order:
//   1. the key check (lib/mcp-auth.ts): nothing else runs without the right key. A refused knock
//      is counted against the visitor's address (30 per 15 minutes, then 429) and gets one audit
//      line, "stranger door-refused",
//   2. the host and origin checks from the MCP toolkit,
//   3. the MCP handler, which reads the request and runs the ability.

import {
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  originValidationResponse,
} from "@modelcontextprotocol/server";
import { ApiError } from "@/lib/api-error";
import { recordTouch } from "@/lib/audit";
import { log } from "@/lib/logger";
import { requireMcpKey } from "@/lib/mcp-auth";
import { createDoorHandler } from "@/lib/mcp/door";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { withLogging } from "@/lib/with-logging";

// Never cache: every call reads the latest data.
export const dynamic = "force-dynamic";

// Built once and reused (the docs advise creating it outside the request).
const handler = createDoorHandler();

// Which addresses may be used to reach this server. VERCEL_PROJECT_PRODUCTION_URL is set by
// Vercel itself (for example "my-app.vercel.app", no https://), so nothing is typed into
// the code. "localhost" is allowed only off production, for testing on my computer.
function allowedHostnames(): string[] {
  const names: string[] = [];
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) names.push(production);
  if (process.env.VERCEL_ENV !== "production") names.push(...localhostAllowedHostnames());
  return names;
}

// A stranger knocked (no key, or a wrong one). Count it against their address: past the limit
// this throws a 429 and writes nothing more. Otherwise it writes one audit line: who (stranger),
// what (door-refused). If the counter itself can't be reached, the knock is still refused and
// still audited: the stranger gets the same 401, never a hint that something is wrong.
async function recordRefusedKnock(request: Request): Promise<void> {
  try {
    await enforceRateLimit("door_refused_ip", clientIp(request.headers));
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) throw error;
    log.warn("door_limit_unavailable", {});
  }
  await recordTouch({ actor: "stranger", action: "door-refused" });
}

// The one function behind GET, POST and DELETE. withLogging adds request_done and safe errors.
const handle = withLogging("/api/mcp", async (request: Request) => {
  // 1. The key check. A wrong or missing key stops here with a 401 (or 503 if not configured).
  try {
    requireMcpKey(request);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) await recordRefusedKnock(request);
    throw error;
  }

  // 2. Host and origin checks. Each returns a ready-made refusal, or undefined if all is well.
  const hosts = allowedHostnames();
  const badHost = hostHeaderValidationResponse(request, hosts);
  if (badHost) return badHost;
  const badOrigin = originValidationResponse(request, hosts);
  if (badOrigin) return badOrigin;

  // 3. Hand the request to the MCP toolkit, which answers it.
  return handler.fetch(request);
});

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
