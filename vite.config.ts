import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { isMigrationFile } from "./scripts/migration-plan.mjs";

/** The files `src/lib/db.ts` globs — same directory, same non-recursive scope. */
function hasGlobbedMigrations(root: string): boolean {
  try {
    return readdirSync(join(root, "migrations")).some(isMigrationFile);
  } catch {
    return false;
  }
}

/**
 * Finish PGLite bootstrap during dev-server setup (before traffic). Vite awaits
 * async `configureServer` hooks. Production: `src/lib/db` kicks `ensureDbReady`
 * on import.
 *
 * Vite awaiting the hook puts this on time-to-first-render, so an app with no
 * migrations — no schema to apply — skips it entirely rather than paying for a
 * PGLite instance it never queries.
 */
function pgliteBootstrapPlugin(): Plugin {
  return {
    name: "app-builder:pglite-bootstrap",
    apply: "serve",
    async configureServer(server) {
      if (!hasGlobbedMigrations(server.config.root)) return;
      try {
        const mod = (await server.ssrLoadModule("/src/lib/db.ts")) as {
          ensureDbReady?: () => Promise<void>;
        };
        if (typeof mod.ensureDbReady === "function") {
          await mod.ensureDbReady();
        }
      } catch (err) {
        console.error("[app-builder] DB bootstrap failed:", err);
        throw err;
      }
    },
  };
}

export default defineConfig(({ command, isPreview }) => ({
  // Build identity shown in the app footer (ENV-04) and /api/health. Vercel sets
  // these at build time; locally the footer reads "local".
  define: {
    __GSG_BUILD__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "local"),
    __GSG_ENV__: JSON.stringify(process.env.GSG_DEPLOY_ENV ?? process.env.VERCEL_ENV ?? "development"),
  },
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 8081,
    strictPort: true,
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    pgliteBootstrapPlugin(),
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview
      ? [
          nitro({
            preset: "vercel",
            // PGLite loads pglite.wasm / pglite.data beside its own module at
            // runtime. Bundling it drops those files and the server crashes on
            // its first query whenever it falls back to PGLite (every Preview
            // without an isolated database, DEC-024). Trace the whole package.
            traceDeps: ["@electric-sql/pglite*"],
            // A benchmark batch probes up to five chain sites in parallel with a
            // 30 s per-chain deadline (DEC-036). 60 s is within the free plan.
            vercel: {
              functionRules: {
                "/api/admin/benchmark": { maxDuration: 60 },
                "/api/admin/coverage": { maxDuration: 60 },
              },
            },
          }),
        ]
      : []),
    viteReact(),
  ],
}));
