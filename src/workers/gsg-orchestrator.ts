import { spawn } from "node:child_process";
import { enqueueJobs, placesMissingWebsite } from "../lib/index-store.ts";

const workers = Math.max(1, Number(process.env.GSG_WORKERS || 4));
const batch = Math.max(1, Number(process.env.GSG_BATCH || 8));
const offset = Math.max(0, Number(process.env.GSG_OFFSET || 0));
const places = placesMissingWebsite(batch, offset);
enqueueJobs(places);
const started = Date.now();
await Promise.all(
  Array.from({ length: Math.min(workers, places.length) }, (_, index) =>
    new Promise<void>((resolve) => {
      const child = spawn(process.execPath, ["--experimental-strip-types", "src/workers/gsg-worker.ts"], {
        env: { ...process.env, GSG_WORKER_ID: String(index), XAI_API_KEY: "" },
        stdio: "inherit",
      });
      child.on("exit", () => resolve());
    }),
  ),
);
console.log(JSON.stringify({ workers, queued: places.length, offset, wallMs: Date.now() - started }));