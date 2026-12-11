import { createFileRoute } from "@tanstack/react-router";
import { healthResponse } from "../../lib/ops/health.server";

/** GET /api/health — deployment and isolation check (see src/lib/ops/health.server.ts). */
export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: () => healthResponse() } },
});
