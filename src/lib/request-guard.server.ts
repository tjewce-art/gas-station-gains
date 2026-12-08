import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { enforce } from "./rate-limit";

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

export function guard(action: string) {
  enforce(clientKey(), action);
}
