import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { takeShared } from "./durable-limits";
import { enforce, RateLimitError } from "./rate-limit";

/**
 * Server-only (`.server.ts`): reads the caller's address for rate limiting.
 * Import dynamically from inside a server function handler.
 */
export function clientKey() {
  const forwarded = getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim();
  const real = getRequestHeader("x-real-ip")?.trim();
  let ip: string | undefined;
  try {
    ip = getRequestIP({ xForwardedFor: true }) ?? undefined;
  } catch {
    ip = undefined;
  }
  return (forwarded || real || ip || "unknown").slice(0, 64);
}

/**
 * Per-instance token bucket first (cheap, no I/O), then the shared limit across
 * instances for actions that cause outbound work (SEC-04). Saved-menu reads
 * ("menu") have no shared limit, so they never wait on the database.
 */
export async function guard(action: string) {
  const key = clientKey();
  enforce(key, action);
  if (!(await takeShared(key, action))) throw new RateLimitError();
}
