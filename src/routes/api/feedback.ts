import { createFileRoute } from "@tanstack/react-router";
import { feedbackResponse } from "../../lib/ops/admin-endpoints.server";

/** POST /api/feedback (see src/lib/ops/admin-endpoints.server.ts). */
export const Route = createFileRoute("/api/feedback")({
  server: { handlers: { POST: ({ request }) => feedbackResponse(request) } },
});
