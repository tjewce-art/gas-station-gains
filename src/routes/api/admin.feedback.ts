import { createFileRoute } from "@tanstack/react-router";
import { adminFeedbackResponse } from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/feedback (see src/lib/ops/admin-endpoints.server.ts). */
export const Route = createFileRoute("/api/admin/feedback")({
  server: { handlers: { GET: ({ request }) => adminFeedbackResponse(request) } },
});
