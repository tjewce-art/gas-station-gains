#!/usr/bin/env node
/**
 * Deploy-time database migrator (node-postgres, `pg`).
 *
 * Runs as a separate step after the build: `npm run vercel-build` (the Vercel
 * build command in vercel.json) = `npm run build && npm run db:migrate`. Plain
 * `npm run build` never touches a database (register ENG-11, ENG-12). It applies pending files
 * in ../migrations to DATABASE_URL. Each file is applied in one transaction and
 * recorded in a `_migrations` table, so it runs once and is safe to re-run.
 *
 * The read is non-recursive, so the opt-in auth schema under migrations/auth/
 * is not applied to an app that never asked for sign-in.
 *
 * No DATABASE_URL (local / preview builds) -> skip; the PGLite fallback applies
 * the same files at startup instead (see src/lib/db.ts).
 */
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";
import { databaseFingerprint, databasePolicy, labelAllows, labelFor } from "./db-policy.mjs";
import { pendingMigrations } from "./migration-plan.mjs";

const policy = databasePolicy(process.env);
if (!policy.useDatabaseUrl) {
  if (policy.reason === "not_set") {
    console.log("[migrate] DATABASE_URL not set — skipping (the PGLite fallback migrates itself).");
  } else {
    // Preview and development never migrate an external database unless the owner
    // has declared it isolated (GSG_DB_ISOLATED=1). DEC-019, DEC-024.
    console.log(`[migrate] ${policy.environment} build — skipping: DATABASE_URL is ignored outside production unless GSG_DB_ISOLATED=1.`);
  }
  process.exit(0);
}
const databaseUrl = /** @type {string} */ (process.env.DATABASE_URL);

/** Advisory lock key for the migrator ("GSG" + 1). */
const MIGRATION_LOCK = 4_741_831;

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

async function main() {
  let entries;
  try {
    entries = await readdir(migrationsDir);
  } catch {
    console.log("[migrate] no migrations/ directory — nothing to do.");
    return;
  }
  // An app with no schema of its own must not pay for a database connection.
  if (pendingMigrations(entries, []).length === 0) {
    console.log("[migrate] no migrations — nothing to do.");
    return;
  }

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  let locked = false;
  try {
    // Two deployments building at once (e.g. quick successive pushes to the beta
    // branch) must not apply the same file twice: one migrator at a time per database.
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
    locked = true;
    await client.query(
      "CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())",
    );
    // Never migrate a production database from another environment (DEC-024).
    const fingerprint = await databaseFingerprint(databaseUrl);
    const labelled = await client
      .query("SELECT label, host_fingerprint FROM gsg_environment LIMIT 1")
      .catch(() => ({ rows: [] }));
    const label = labelled.rows[0]?.label ?? null;
    if (!labelAllows(policy.environment, label, labelled.rows[0]?.host_fingerprint, fingerprint)) {
      console.error(`[migrate] REFUSED: this database is labelled "${label}" and this is a ${policy.environment} build. Nothing was changed.`);
      // Fail the build so a beta pointed at production is never served (DEC-036).
      process.exitCode = 1;
      return;
    }
    const applied = (await client.query("SELECT name FROM _migrations")).rows.map(
      (r) => r.name,
    );

    let count = 0;
    for (const { name } of pendingMigrations(entries, applied)) {
      const text = await readFile(join(migrationsDir, name), "utf8");
      try {
        await client.query("BEGIN");
        // pg's simple-query protocol runs a whole multi-statement file at once.
        await client.query(text);
        await client.query("INSERT INTO _migrations (name) VALUES ($1)", [name]);
        await client.query("COMMIT");
      } catch (err) {
        console.error(`[migrate] error applying ${name}`);
        try {
          await client.query("ROLLBACK");
        } catch {
          // ROLLBACK fails when the connection died — keep the original error.
        }
        throw err;
      }
      console.log(`[migrate] applied ${name}`);
      count += 1;
    }
    await client.query(
      policy.environment === "production"
        ? "INSERT INTO gsg_environment (id, label, host_fingerprint) VALUES (1, $1, $2) ON CONFLICT (id) DO UPDATE SET label = excluded.label, host_fingerprint = excluded.host_fingerprint, labeled_at = now()"
        : "INSERT INTO gsg_environment (id, label, host_fingerprint) VALUES (1, $1, $2) ON CONFLICT (id) DO NOTHING",
      [labelFor(policy.environment), fingerprint],
    ).catch(() => undefined);
    console.log(count ? `[migrate] done — ${count} migration(s) applied.` : "[migrate] up to date.");
    // One machine-readable line (no secrets) that the beta setup script reads
    // from the build log to verify isolation and migrations (DEC-036).
    const finalApplied = (await client.query("SELECT name FROM _migrations")).rows.map((r) => r.name);
    const finalLabel = (await client.query("SELECT label FROM gsg_environment LIMIT 1").catch(() => ({ rows: [] }))).rows[0]?.label ?? null;
    const missing = pendingMigrations(entries, finalApplied).map((m) => m.name);
    console.log(
      `[migrate] verify ${JSON.stringify({ environment: policy.environment, label: finalLabel, fingerprint, isolatedCopy: policy.environment !== "production" && finalLabel === "production" ? labelled.rows[0]?.host_fingerprint !== fingerprint : null, applied: count, pending: missing })}`,
    );
    if (missing.length) {
      console.error(`[migrate] ${missing.length} migration(s) still pending after the run.`);
      process.exitCode = 1;
    }
  } finally {
    if (locked) await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK]).catch(() => undefined);
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[migrate] failed:", err?.message || err);
  // pg errors carry the context needed to debug a bad SQL file.
  for (const key of ["code", "detail", "hint", "position", "where"]) {
    if (err?.[key] != null) console.error(`[migrate]   ${key}: ${err[key]}`);
  }
  process.exit(1);
});
