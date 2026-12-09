/**
 * Owner/admin access for operational endpoints (OC-5 performance §, OC-7 §13; DEC-036).
 *
 * Enabled only when GSG_ADMIN_TOKEN is set (at least 24 characters). Two ways in:
 *   - Scripts send `Authorization: Bearer <token>`.
 *   - The owner signs in once on /admin. The token travels only in a POST body;
 *     the reply sets an HttpOnly, Secure, SameSite=Strict session cookie that
 *     holds an expiry and an HMAC signature, never the token itself.
 * Tokens in URLs (`?key=`) are no longer accepted: they leak into browser
 * history, logs and shared links. Without valid credentials an admin endpoint
 * answers 404, so its existence is not advertised. Rotating the token signs
 * every session out.
 */
export const SESSION_COOKIE = "__Host-gsg_admin";
export const SESSION_SECONDS = 12 * 60 * 60;
const MIN_TOKEN = 24;

function sameSecret(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function adminToken() {
  const token = process.env.GSG_ADMIN_TOKEN ?? "";
  return token.length >= MIN_TOKEN ? token : null;
}

export function adminConfigured() {
  return adminToken() !== null;
}

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(token: string, message: string) {
  const enc = new TextEncoder();
  // The signing key is derived from the token, so a new token invalidates old sessions.
  const keyBytes = await crypto.subtle.digest("SHA-256", enc.encode(`gsg-admin-session|${token}`));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

/** Session value: `v1.<expiry seconds>.<hmac>`. */
export async function makeSession(token: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + SESSION_SECONDS;
  return `v1.${exp}.${await sign(token, `admin|v1|${exp}`)}`;
}

export async function sessionValid(value: string, token: string, now = Date.now()) {
  const [version, expText, signature] = value.split(".");
  if (version !== "v1" || !expText || !signature || !/^\d{1,12}$/.test(expText)) return false;
  const exp = Number(expText);
  if (exp * 1000 <= now || exp * 1000 > now + SESSION_SECONDS * 1000 + 60_000) return false;
  return sameSecret(signature, await sign(token, `admin|v1|${exp}`));
}

function cookieValue(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/** How the request is authenticated as the owner, or null. Query strings are ignored. */
export async function adminAuth(request: Request, now = Date.now()): Promise<"bearer" | "session" | null> {
  const token = adminToken();
  if (!token) return null;
  const header = request.headers.get("authorization") ?? "";
  if (/^Bearer\s+/i.test(header) && sameSecret(header.replace(/^Bearer\s+/i, ""), token)) return "bearer";
  const session = cookieValue(request, SESSION_COOKIE);
  if (session && (await sessionValid(session, token, now))) return "session";
  return null;
}

export async function adminAllowed(request: Request) {
  return (await adminAuth(request)) !== null;
}

/**
 * A state-changing request authenticated by cookie must come from this site's
 * own pages (defence in depth beside SameSite=Strict). Bearer callers are scripts.
 */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** Admin check for POST endpoints: bearer, or a session cookie from a same-origin page. */
export async function adminMayChange(request: Request) {
  const how = await adminAuth(request);
  return how === "bearer" || (how === "session" && sameOrigin(request));
}

export function notFound() {
  return new Response(JSON.stringify({ ok: false }), { status: 404, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

function sessionCookie(value: string, maxAge: number) {
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

/** POST /api/admin/session — sign in with the token in the body; sets the session cookie. */
export async function adminLoginResponse(request: Request) {
  const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
  const token = adminToken();
  if (!token) return json({ ok: false, error: "Admin access is not set up on this deployment." }, 404);
  if (!sameOrigin(request)) return json({ ok: false }, 403);
  const { hitWindow } = await import("../durable-limits");
  const bucket = await clientBucket(request);
  if (!(await hitWindow(`admin-login|${bucket}`, 5)) || !(await hitWindow("admin-login|all", 30))) {
    return json({ ok: false, error: "Too many attempts. Wait a minute." }, 429);
  }
  const text = await request.text().catch(() => "");
  let given = "";
  try {
    given = String((JSON.parse(text) as { token?: unknown }).token ?? "");
  } catch {
    given = "";
  }
  if (!sameSecret(given.trim(), token)) return json({ ok: false, error: "That password is not right." }, 401);
  return json({ ok: true, expiresInSeconds: SESSION_SECONDS }, 200, { "set-cookie": sessionCookie(await makeSession(token), SESSION_SECONDS) });
}

/** DELETE /api/admin/session — sign out. */
export function adminLogoutResponse() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "content-type": "application/json", "cache-control": "no-store", "set-cookie": sessionCookie("", 0) },
  });
}

/** One-way, non-reversible client bucket for abuse limits. The address itself is never stored. */
export async function clientBucket(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const salt = process.env.GSG_ADMIN_TOKEN ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "gsg";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}`));
  return [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
