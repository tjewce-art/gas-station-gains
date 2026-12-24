import { createFileRoute } from "@tanstack/react-router";
import { adminLoginResponse, adminLogoutResponse } from "../../lib/ops/admin.server";

/** POST /api/admin/session signs in (token in the body only); DELETE signs out. See src/lib/ops/admin.server.ts. */
export const Route = createFileRoute("/api/admin/session")({
  server: {
    handlers: {
      POST: ({ request }) => adminLoginResponse(request),
      DELETE: () => adminLogoutResponse(),
    },
  },
});
