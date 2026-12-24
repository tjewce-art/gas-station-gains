/**
 * Beta readiness checks (OC-7 §12, owner request 2026-12-09; DEC-036).
 *
 * Pure: turns the health report and migration state into plain-language
 * pass/fail lines for the admin dashboard and for the deployment log, where
 * engineering reads them through the Vercel API without opening the site.
 * Never includes a secret: only labels, counts and short fingerprints.
 */
export type CheckState = "pass" | "fail" | "warn";
export type BetaCheck = { id: string; state: CheckState; title: string; detail: string };

export type CheckInput = {
  environment: string;
  database: { source?: unknown; label?: unknown; refusal?: unknown; ok?: unknown; durable?: unknown; policy?: unknown };
  migrations: { expected: string[]; applied: string[] };
  paidDiscoveryApproved: boolean;
  aiResearchEnabled: boolean;
};

export function migrationState(expected: string[], applied: string[]) {
  const done = new Set(applied);
  const shipped = new Set(expected);
  return {
    expected: expected.length,
    applied: expected.filter((name) => done.has(name)).length,
    pending: expected.filter((name) => !done.has(name)),
    // Applied by a newer build than this one (e.g. after a rollback): not an error.
    unknown: applied.filter((name) => !shipped.has(name)),
  };
}

export function betaChecks(input: CheckInput): BetaCheck[] {
  const db = input.database;
  const checks: BetaCheck[] = [];
  const isProd = input.environment === "production";
  checks.push({
    id: "environment",
    state: input.environment === "preview" ? "pass" : isProd ? "warn" : "warn",
    title: "Running as the private beta (Preview)",
    detail: input.environment === "preview" ? "This is a Preview deployment, separate from production." : `Environment is "${input.environment}".`,
  });
  checks.push({
    id: "database_reachable",
    state: db.ok === true ? "pass" : "fail",
    title: "Database answers",
    detail: db.ok === true ? "The database answered a test query." : "The database did not answer. Menus cannot be saved.",
  });
  const refused = typeof db.refusal === "string" && db.refusal.length > 0;
  const label = typeof db.label === "string" ? db.label : null;
  const isolated = isProd || (!refused && label !== "production");
  checks.push({
    id: "database_isolated",
    state: isolated ? "pass" : "fail",
    title: "Production data is protected",
    detail: refused
      ? "This deployment was given the production database and refused to use it. Nothing was changed. The beta needs its own database branch."
      : label === "production" && !isProd
        ? "This deployment reports the production database. Stop and tell engineering."
        : isProd
          ? "This is production."
          : db.source === "neon"
            ? `Using a separate database (${label ?? "unlabelled"}). Production is not touched.`
            : "Using a temporary in-memory database. Production cannot be touched.",
  });
  checks.push({
    id: "database_persistent",
    state: db.source === "neon" ? "pass" : "warn",
    title: "Saved menus last between visits",
    detail:
      db.source === "neon"
        ? "The beta keeps its research in its own Neon database branch."
        : "The beta runs on a temporary database: research and benchmark results disappear when the server restarts.",
  });
  const m = migrationState(input.migrations.expected, input.migrations.applied);
  checks.push({
    id: "migrations",
    state: db.ok !== true ? "fail" : m.pending.length === 0 ? "pass" : "fail",
    title: "Database structure is up to date",
    detail:
      db.ok !== true
        ? "Could not read the migration record."
        : m.pending.length === 0
          ? `All ${m.expected} migrations applied.`
          : `${m.pending.length} of ${m.expected} migrations missing: ${m.pending.join(", ")}.`,
  });
  checks.push({
    id: "no_ai_dependency",
    state: input.aiResearchEnabled ? "warn" : "pass",
    title: "No external AI in customer results",
    detail: input.aiResearchEnabled ? "External AI research is switched on for this deployment." : "External AI research is off.",
  });
  checks.push({
    id: "no_paid_services",
    state: input.paidDiscoveryApproved ? "warn" : "pass",
    title: "No paid services switched on",
    detail: input.paidDiscoveryApproved ? "Paid place discovery is approved on this deployment." : "Only free discovery sources are used.",
  });
  return checks;
}

export function overall(checks: BetaCheck[]): CheckState {
  if (checks.some((c) => c.state === "fail")) return "fail";
  if (checks.some((c) => c.state === "warn")) return "warn";
  return "pass";
}
