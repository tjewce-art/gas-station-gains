import { createFileRoute } from "@tanstack/react-router";
import { adminReviewResponse } from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/review (see src/lib/ops/admin-endpoints.server.ts). */
export const Route = createFileRoute("/api/admin/review")({
  server: { handlers: { GET: ({ request }) => adminReviewResponse(request) } },
});
