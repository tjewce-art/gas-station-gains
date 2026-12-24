/**
 * Abuse controls (register SEC-04). A token bucket per client key and action.
 * Per-instance only: this bounds what one visitor can make one server instance
 * do. Durable cross-instance limits need the shared database (INF-01); until
 * then paid providers stay disabled (FIN-03).
 */

export type Limit = { capacity: number; refillPerSecond: number };

export const LIMITS: Record<string, Limit> = {
  search: { capacity: 20, refillPerSecond: 20 / 60 },
  town: { capacity: 20, refillPerSecond: 20 / 60 },
  // Name search (DEC-079): two public map services per search.
  place: { capacity: 10, refillPerSecond: 10 / 60 },
  menu: { capacity: 120, refillPerSecond: 120 / 60 },
};

type Bucket = { tokens: number; at: number };
const buckets = new Map<string, Bucket>();
const MAX_KEYS = 20_000;

export class RateLimitError extends Error {
  readonly status = 429;
  constructor() {
    super("Too many requests. Wait a moment and try again.");
    this.name = "RateLimitError";
  }
}

/** Takes one token. Returns false when the bucket is empty. */
export function take(clientKey: string, action: string, now = Date.now(), limits = LIMITS): boolean {
  const limit = limits[action];
  if (!limit) return true;
  const key = `${action}|${clientKey}`;
  const bucket = buckets.get(key) ?? { tokens: limit.capacity, at: now };
  const refilled = Math.min(limit.capacity, bucket.tokens + ((now - bucket.at) / 1000) * limit.refillPerSecond);
  if (refilled < 1) {
    buckets.set(key, { tokens: refilled, at: now });
    return false;
  }
  buckets.delete(key);
  buckets.set(key, { tokens: refilled - 1, at: now });
  if (buckets.size > MAX_KEYS) {
    const oldest = buckets.keys().next().value;
    if (oldest !== undefined) buckets.delete(oldest);
  }
  return true;
}

export function enforce(clientKey: string, action: string) {
  if (!take(clientKey, action)) throw new RateLimitError();
}

/** For tests. */
export function resetLimits() {
  buckets.clear();
}
