import assert from "node:assert/strict";

const inflight = new Map();

function singleFlight(id, run) {
  const current = inflight.get(id);
  if (current) return current;
  const job = run().finally(() => inflight.delete(id));
  inflight.set(id, job);
  return job;
}

let runs = 0;
const callers = Array.from({ length: 200 }, () =>
  singleFlight("same-diner", async () => {
    runs += 1;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return { dishes: 3 };
  }),
);
const results = await Promise.all(callers);
assert.equal(runs, 1);
assert.equal(results.length, 200);
assert.equal(results.every((row) => row.dishes === 3), true);
console.log("single-flight ok", { callers: results.length, researchJobs: runs });
