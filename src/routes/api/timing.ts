import { createFileRoute } from "@tanstack/react-router";
import { collectTiming } from "../../lib/ops/timing.server";

/** POST /api/timing — real-device timing beacons (see src/lib/ops/timing.server.ts). */
export const Route = createFileRoute("/api/timing")({
  server: { handlers: { POST: ({ request }) => collectTiming(request) } },
});
