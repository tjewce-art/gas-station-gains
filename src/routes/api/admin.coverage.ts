import { createFileRoute } from "@tanstack/react-router";
import {
  adminCoverageResponse,
  adminCoverageRunResponse,
} from "../../lib/ops/admin-endpoints.server";

/** GET /api/admin/coverage: chains by stage and pilot results. POST: registry rebuild or next pilot step (DEC-052). */
export const Route = createFileRoute("/api/admin/coverage")({
  server: {
    handlers: {
      GET: ({ request }) => adminCoverageResponse(request),
      POST: ({ request }) => adminCoverageRunResponse(request),
    },
  },
});
