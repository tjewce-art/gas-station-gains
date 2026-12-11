/**
 * Browser side of real-device timing (src/lib/timing.ts). Samples are batched
 * and sent with navigator.sendBeacon when the page is hidden, when ten are
 * waiting, or every 15 seconds. Only the metric, milliseconds and fixed tags are
 * sent: no location, place name or identifier. Failures are ignored; timing must
 * never affect the customer.
 */
export type BeaconTags = {
  cache?: "warm" | "cold";
  kind?: "chain" | "independent" | "mixed";
  lane?: "quick" | "lunch";
  outcome?: "ok" | "none" | "timeout" | "error";
};

type Sample = BeaconTags & { metric: string; ms: number; device: "mobile" | "desktop" | "synthetic" };

const ENDPOINT = "/api/timing";
const FLUSH_AT = 10;
const FLUSH_EVERY_MS = 15_000;
let queue: Sample[] = [];
let timer: number | null = null;
let listening = false;

function device(): "mobile" | "desktop" | "synthetic" {
  try {
    // Set by the measurement harness so scripted runs never count as real phones.
    if (localStorage.getItem("gsg-synthetic") === "1") return "synthetic";
    if (window.matchMedia?.("(pointer: coarse)").matches) return "mobile";
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop";
  } catch {
    return "desktop";
  }
}

export function flushBeacons() {
  if (typeof window === "undefined" || queue.length === 0) return;
  const batch = queue.slice(0, 20);
  queue = queue.slice(20);
  const body = JSON.stringify({ s: batch });
  try {
    const sent = typeof navigator.sendBeacon === "function" && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }));
    if (!sent) void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
  } catch {
    // ignored
  }
  if (queue.length > 0) flushBeacons();
}

export function sendTiming(metric: string, ms: number, tags: BeaconTags = {}) {
  if (typeof window === "undefined" || !Number.isFinite(ms) || ms < 0) return;
  queue.push({ metric, ms: Math.round(ms), device: device(), ...tags });
  if (queue.length > 100) queue = queue.slice(-100);
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushBeacons();
    });
    window.addEventListener("pagehide", flushBeacons);
  }
  if (queue.length >= FLUSH_AT) flushBeacons();
  else if (timer == null) {
    timer = window.setTimeout(() => {
      timer = null;
      flushBeacons();
    }, FLUSH_EVERY_MS);
  }
}
