import { createFileRoute } from "@tanstack/react-router";
import { adminBenchmarkResponse, adminBenchmarkRunResponse } from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/benchmark (runs, or ?run=) and POST (next batch). See src/lib/ops/admin-endpoints.server.ts. */
export const Route = createFileRoute("/api/admin/benchmark")({
  server: {
    handlers: {
      GET: ({ request }) => adminBenchmarkResponse(request),
      POST: ({ request }) => adminBenchmarkRunResponse(request),
    },
  },
});
