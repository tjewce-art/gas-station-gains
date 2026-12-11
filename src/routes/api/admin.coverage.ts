import { createFileRoute } from "@tanstack/react-router";
import { adminCoverageResponse } from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/coverage: detected chains and their menu coverage (DEC-051). */
export const Route = createFileRoute("/api/admin/coverage")({
  server: { handlers: { GET: ({ request }) => adminCoverageResponse(request) } },
});
