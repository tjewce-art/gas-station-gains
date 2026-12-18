import { createFileRoute } from "@tanstack/react-router";
import { drainResponse } from "../../../lib/ops/drain.server";

/** POST /api/research/drain — bounded queue drain (see src/lib/ops/drain.server.ts). */
export const Route = createFileRoute("/api/research/drain")({
  server: { handlers: { POST: ({ request }) => drainResponse(request) } },
});
