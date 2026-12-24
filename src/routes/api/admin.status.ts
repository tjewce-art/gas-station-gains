import { createFileRoute } from "@tanstack/react-router";
import { adminStatusResponse } from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/status — beta readiness checks (see src/lib/ops/admin-endpoints.server.ts). */
export const Route = createFileRoute("/api/admin/status")({
  server: { handlers: { GET: ({ request }) => adminStatusResponse(request) } },
});
