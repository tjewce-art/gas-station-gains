/* global __ENV */
import http from "k6/http";
import { check, sleep } from "k6";

// Reproducible discovery load. This does not prove 10,000 users.
// Run a step only after pointing BASE at a deployed app and a simulated provider.
// Example: k6 run -e BASE=http://127.0.0.1:8080 -e VUS=20 -e DURATION=15s scripts/load/discovery.k6.js
export const options = {
  vus: Number(__ENV.VUS || 20),
  duration: __ENV.DURATION || "15s",
  thresholds: {
    http_req_failed: ["rate<0.05"],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE || "http://127.0.0.1:8080"}/`);
  check(res, { "shell responds": (row) => row.status === 200 });
  sleep(1);
}
