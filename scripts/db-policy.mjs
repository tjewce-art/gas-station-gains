// @ts-check
/**
 * Database environment policy (owner Phase 1 review: "Development and Preview
 * environments must never automatically modify production data").
 * Shared by the runtime (`src/lib/db.ts`) and the migrator (`scripts/migrate.mjs`).
 *
 * - Production (VERCEL_ENV=production, or GSG_DEPLOY_ENV=production on a
 *   non-Vercel host) uses DATABASE_URL.
 * - Any other environment (Vercel Preview, local development, tests) ignores
 *   DATABASE_URL unless the owner declares that database isolated with
 *   GSG_DB_ISOLATED=1. Without the declaration it runs on the in-memory PGLite
 *   fallback and cannot touch any external database.
 * - Defence in depth: a database labelled "production" in gsg_environment is
 *   refused by every non-production runtime and migrator, even when
 *   GSG_DB_ISOLATED=1 was set by mistake.
 */

/** @typedef {"production" | "preview" | "development"} DeployEnv */

/**
 * @param {Record<string, string | undefined>} env
 * @returns {DeployEnv}
 */
export function deployEnv(env) {
  const raw = String(env.GSG_DEPLOY_ENV || env.VERCEL_ENV || "").trim().toLowerCase();
  if (raw === "production") return "production";
  if (raw === "preview") return "preview";
  return "development";
}

/**
 * @param {Record<string, string | undefined>} env
 * @returns {{ useDatabaseUrl: boolean, environment: DeployEnv, reason: "not_set" | "production" | "declared_isolated" | "ignored_outside_production" }}
 */
export function databasePolicy(env) {
  const environment = deployEnv(env);
  const url = env.DATABASE_URL;
  if (!url || !url.trim()) return { useDatabaseUrl: false, environment, reason: "not_set" };
  if (environment === "production") return { useDatabaseUrl: true, environment, reason: "production" };
  if (env.GSG_DB_ISOLATED === "1") return { useDatabaseUrl: true, environment, reason: "declared_isolated" };
  return { useDatabaseUrl: false, environment, reason: "ignored_outside_production" };
}

/**
 * The label a migrator writes into an unlabelled database.
 * @param {DeployEnv} environment
 */
export function labelFor(environment) {
  return environment === "production" ? "production" : `isolated-${environment}`;
}

/**
 * Short, non-secret fingerprint of the database a URL points at: SHA-256 of the
 * host (Neon "-pooler" suffix removed) and database name. No user, password or
 * full host is revealed. Returns null for an unparsable URL.
 * @param {string | undefined} url
 * @returns {Promise<string | null>}
 */
export async function databaseFingerprint(url) {
  if (!url) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace("-pooler.", ".");
  const name = parsed.pathname.replace(/^\//, "").toLowerCase();
  const bytes = new TextEncoder().encode(`${host}/${name}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Whether a runtime or migrator in `environment` may use a database whose label
 * row says `label` (written at `labelFingerprint`), reached now at `currentFingerprint`.
 * A production-labelled database reached at its own host is refused outside
 * production. A copy (Neon branch) has another host and is allowed.
 * @param {DeployEnv} environment
 * @param {string | null | undefined} label
 * @param {string | null | undefined} [labelFingerprint]
 * @param {string | null | undefined} [currentFingerprint]
 */
export function labelAllows(environment, label, labelFingerprint, currentFingerprint) {
  if (environment === "production") return true;
  if (label !== "production") return true;
  if (labelFingerprint && currentFingerprint && labelFingerprint !== currentFingerprint) return true;
  return false;
}
