import { createFileRoute } from "@tanstack/react-router";
import { timingReportResponse } from "../../lib/ops/timing.server";

/** GET /api/timing/report — p50/p95/p99 per metric (see src/lib/ops/timing.server.ts). */
export const Route = createFileRoute("/api/timing/report")({
  server: { handlers: { GET: ({ request }) => timingReportResponse(request) } },
});
