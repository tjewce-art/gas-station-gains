/**
 * Owner/admin access for operational endpoints (OC-5 performance §, OC-7 §13).
 *
 * Enabled only when GSG_ADMIN_TOKEN is set (at least 24 characters). Callers send
 * `Authorization: Bearer <token>`, or `?key=<token>` so the owner can open a
 * report on a phone. A query key can end up in browser history and server logs:
 * use a token for this beta only and rotate it after sharing a link. Without a
 * valid token the endpoint answers 404, so its existence is not advertised.
 */
function sameSecret(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function adminConfigured() {
  return (process.env.GSG_ADMIN_TOKEN ?? "").length >= 24;
}

export function adminAllowed(request: Request) {
  const token = process.env.GSG_ADMIN_TOKEN ?? "";
  if (token.length < 24) return false;
  const header = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const query = new URL(request.url).searchParams.get("key") ?? "";
  return sameSecret(header, token) || sameSecret(query, token);
}

export function notFound() {
  return new Response(JSON.stringify({ ok: false }), { status: 404, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

/** One-way, non-reversible client bucket for abuse limits. The address itself is never stored. */
export async function clientBucket(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const salt = process.env.GSG_ADMIN_TOKEN ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "gsg";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}`));
  return [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
