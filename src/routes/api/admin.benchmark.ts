import { createFileRoute } from "@tanstack/react-router";
import { adminBenchmarkResponse } from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/benchmark (see src/lib/ops/admin-endpoints.server.ts). */
export const Route = createFileRoute("/api/admin/benchmark")({
  server: { handlers: { GET: ({ request }) => adminBenchmarkResponse(request) } },
});
