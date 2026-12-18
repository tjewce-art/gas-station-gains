/**
 * The only way research code may fetch a page from the open web (SEC-02, SEC-03).
 *
 * - http/https only, default ports only.
 * - Every hostname is resolved and every resolved address is checked; the
 *   connection is made to the address that was checked (no DNS rebinding).
 * - Redirects are followed manually (at most 3) and each hop is re-checked.
 * - Body is streamed and capped (after decompression); requests time out.
 * - Only text-like content types are accepted.
 */
import type { LookupFunction } from "node:net";

/*
 * Node's network modules load lazily, only when a fetch actually runs on the
 * server. This module is reachable from files the client bundle also imports
 * (discovery types, server-function modules), and a top-level node:dns import
 * crashes the browser. URL screening below is pure and safe anywhere.
 */
type NodeModules = {
  dns: typeof import("node:dns");
  http: typeof import("node:http");
  https: typeof import("node:https");
  zlib: typeof import("node:zlib");
};
let nodeModules: Promise<NodeModules> | null = null;
function loadNode(): Promise<NodeModules> {
  nodeModules ??= Promise.all([
    import("node:dns"),
    import("node:http"),
    import("node:https"),
    import("node:zlib"),
  ]).then(([dns, http, https, zlib]) => ({ dns, http, https, zlib }));
  return nodeModules;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** 4, 6 or 0, like node:net isIP, without importing node:net. */
export function isIP(value: string): 0 | 4 | 6 {
  if (IPV4.test(value)) return 4;
  if (value.includes(":") && /^[0-9a-f:.]+$/i.test(value)) {
    try {
      new URL(`http://[${value}]/`);
      return 6;
    } catch {
      return 0;
    }
  }
  return 0;
}

/**
 * Nominatim usage policy: at most 1 request per second, identified, results cached.
 * Every Nominatim call waits its turn here (per server instance; GSG's volume is low).
 */
let nominatimNext = 0;
export async function nominatimTurn() {
  const now = Date.now();
  const at = Math.max(now, nominatimNext);
  nominatimNext = at + 1100;
  if (at > now) await new Promise((resolve) => setTimeout(resolve, at - now));
}

export const SAFE_FETCH_MAX_BYTES = 1_500_000;
/** Restaurant menu PDFs carry fonts and photos; their cap is larger (milestone "real meals"). */
export const SAFE_FETCH_MAX_PDF_BYTES = 6_000_000;
export const SAFE_FETCH_TIMEOUT_MS = 8_000;
export const SAFE_FETCH_MAX_REDIRECTS = 3;
const USER_AGENT = "GasStationGainsResearch/1.0 (+menu research)";
const ALLOWED_TYPES =
  /^(text\/html|text\/plain|application\/xhtml\+xml|application\/json|application\/ld\+json|application\/pdf|text\/xml|application\/xml)/i;

export type SafeFetchCode =
  | "blocked_url"
  | "blocked_address"
  | "too_many_redirects"
  | "too_large"
  | "timeout"
  | "bad_type"
  | "network";

export class SafeFetchError extends Error {
  readonly code: SafeFetchCode;
  constructor(message: string, code: SafeFetchCode) {
    super(message);
    this.name = "SafeFetchError";
    this.code = code;
  }
}

export type SafeResponse = {
  url: string;
  status: number;
  ok: boolean;
  contentType: string;
  text: string;
  redirects: string[];
};

function ipv4Parts(ip: string) {
  return ip.split(".").map((part) => Number(part));
}

/** True for any address a public web page must never resolve to. */
export function isBlockedAddress(raw: string): boolean {
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);
  const family = isIP(ip);
  if (family === 4) {
    const [a, b, c] = ipv4Parts(ip);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true; // multicast, reserved, broadcast
    return false;
  }
  if (family === 6) {
    if (ip === "::" || ip === "::1") return true;
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isBlockedAddress(mapped[1]);
    const mappedHex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const high = parseInt(mappedHex[1], 16);
      const low = parseInt(mappedHex[2], 16);
      return isBlockedAddress(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }
    if (/^64:ff9b:/.test(ip)) return true; // NAT64
    const first = parseInt(ip.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local (incl. fd00:ec2::254)
    if ((first & 0xffc0) === 0xfe80) return true; // link-local
    if ((first & 0xffc0) === 0xfec0) return true; // site-local (deprecated)
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (first === 0x2001 && /^2001:0?db8:/.test(ip)) return true; // documentation
    return false;
  }
  return true; // not an IP at all: refuse
}

/** Parses and screens a URL before any network activity. Returns null when refused. */
export function screenUrl(raw: string | undefined | null): URL | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host.endsWith(".home.arpa")
  )
    return null;
  // The WHATWG parser already normalizes decimal, octal and hex IPv4 forms to dotted quads.
  const bare = host.startsWith("[") ? host.slice(1, -1) : host;
  if (isIP(bare) && isBlockedAddress(bare)) return null;
  if (!isIP(bare) && !host.includes(".")) return null; // single-label names resolve inside networks
  return url;
}

type Resolver = (hostname: string) => Promise<{ address: string; family: number }[]>;

const dnsCache = new Map<
  string,
  { at: number; addresses: Promise<{ address: string; family: number }[]> }
>();
const DNS_TTL_MS = 60_000;

async function lookupOnce(hostname: string): Promise<{ address: string; family: number }[]> {
  const { dns } = await loadNode();
  return new Promise((resolve, reject) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) reject(error);
      else resolve(addresses);
    });
  });
}

/**
 * System DNS with a short shared cache: one lookup per host serves parallel page
 * fetches (serverless resolvers answer EBUSY under bursts), with one retry on a
 * transient error. Every answer is still screened by guardedLookup on each use.
 */
const systemResolver: Resolver = async (hostname) => {
  const key = hostname.toLowerCase();
  const hit = dnsCache.get(key);
  if (hit && Date.now() - hit.at < DNS_TTL_MS) return hit.addresses;
  const addresses = lookupOnce(key).catch(async (error: { code?: string }) => {
    if (error?.code !== "EBUSY" && error?.code !== "EAI_AGAIN") throw error;
    await new Promise((r) => setTimeout(r, 150));
    return lookupOnce(key);
  });
  dnsCache.set(key, { at: Date.now(), addresses });
  addresses.catch(() => dnsCache.delete(key));
  if (dnsCache.size > 500) dnsCache.delete(dnsCache.keys().next().value as string);
  return addresses;
};

/** A lookup for http(s).request that only ever hands back screened addresses. */
export function guardedLookup(resolver: Resolver = systemResolver): LookupFunction {
  return ((hostname: string, options: unknown, callback: (...args: unknown[]) => void) => {
    const wantAll =
      typeof options === "object" &&
      options !== null &&
      (options as { all?: boolean }).all === true;
    const bare = hostname.startsWith("[") ? hostname.slice(1, -1) : hostname;
    const literal = isIP(bare);
    const resolved = literal
      ? Promise.resolve([{ address: bare, family: literal }])
      : resolver(hostname);
    resolved.then(
      (addresses) => {
        if (addresses.length === 0 || addresses.some((row) => isBlockedAddress(row.address))) {
          callback(
            new SafeFetchError(
              `Refused ${hostname}: private or reserved address`,
              "blocked_address",
            ),
          );
          return;
        }
        if (wantAll) callback(null, addresses);
        else callback(null, addresses[0].address, addresses[0].family);
      },
      (error) => callback(error),
    );
  }) as LookupFunction;
}

type FetchOptions = {
  accept?: string;
  timeoutMs?: number;
  maxBytes?: number;
  resolver?: Resolver;
  /** For tests: replaces the network layer. Receives the screened URL and the guarded lookup. */
  transport?: (url: URL, lookup: LookupFunction, signal: AbortSignal) => Promise<RawResponse>;
};

type RawResponse = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: AsyncIterable<Buffer>;
};

async function nodeTransport(
  url: URL,
  lookup: LookupFunction,
  signal: AbortSignal,
  accept: string,
): Promise<RawResponse> {
  const { http, https } = await loadNode();
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(
      url,
      {
        method: "GET",
        lookup,
        signal,
        headers: {
          Accept: accept,
          "Accept-Encoding": "gzip, deflate, br",
          "User-Agent": USER_AGENT,
        },
      },
      (response) =>
        resolve({ status: response.statusCode ?? 0, headers: response.headers, body: response }),
    );
    request.on("error", reject);
    request.end();
  });
}

function header(headers: RawResponse["headers"], name: string) {
  const value = headers[name];
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function readCapped(raw: RawResponse, maxBytes: number): Promise<Buffer> {
  const encoding = header(raw.headers, "content-encoding").toLowerCase();
  const declared = Number(header(raw.headers, "content-length"));
  if (!encoding && Number.isFinite(declared) && declared > maxBytes)
    throw new SafeFetchError("Response too large", "too_large");
  const zlib = encoding ? (await loadNode()).zlib : null;
  const decoder = !zlib
    ? null
    : encoding === "gzip" || encoding === "x-gzip"
      ? zlib.createGunzip()
      : encoding === "deflate"
        ? zlib.createInflate()
        : encoding === "br"
          ? zlib.createBrotliDecompress()
          : null;
  const chunks: Buffer[] = [];
  let size = 0;
  const take = (chunk: Buffer) => {
    size += chunk.length;
    if (size > maxBytes) throw new SafeFetchError("Response too large", "too_large");
    chunks.push(chunk);
  };
  if (!decoder) {
    for await (const chunk of raw.body) take(Buffer.from(chunk));
    return Buffer.concat(chunks);
  }
  const done = new Promise<void>((resolve, reject) => {
    decoder.on("data", (chunk: Buffer) => {
      try {
        take(chunk);
      } catch (error) {
        decoder.destroy();
        reject(error);
      }
    });
    decoder.on("end", resolve);
    decoder.on("error", reject);
  });
  for await (const chunk of raw.body) {
    if (!decoder.write(chunk)) await new Promise((resolve) => decoder.once("drain", resolve));
  }
  decoder.end();
  await done;
  return Buffer.concat(chunks);
}

/** Fetches a public web page under the rules above. Throws SafeFetchError when refused. */
export async function safeFetch(rawUrl: string, options: FetchOptions = {}): Promise<SafeResponse> {
  const accept =
    options.accept ?? "text/html,application/xhtml+xml,application/pdf;q=0.8,*/*;q=0.1";
  const maxBytes = options.maxBytes ?? SAFE_FETCH_MAX_BYTES;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? SAFE_FETCH_TIMEOUT_MS);
  const lookup = guardedLookup(options.resolver);
  const redirects: string[] = [];
  try {
    let current = screenUrl(rawUrl);
    if (!current) throw new SafeFetchError(`Refused URL ${rawUrl}`, "blocked_url");
    for (let hop = 0; ; hop += 1) {
      let raw: RawResponse;
      try {
        raw = options.transport
          ? await options.transport(current, lookup, controller.signal)
          : await nodeTransport(current, lookup, controller.signal, accept);
      } catch (error) {
        if (error instanceof SafeFetchError) throw error;
        if (controller.signal.aborted) throw new SafeFetchError("Timed out", "timeout");
        const cause = (error as { cause?: unknown })?.cause;
        if (cause instanceof SafeFetchError) throw cause;
        throw new SafeFetchError(
          error instanceof Error ? error.message : "Network error",
          "network",
        );
      }
      if (raw.status >= 300 && raw.status < 400 && header(raw.headers, "location")) {
        if (hop >= SAFE_FETCH_MAX_REDIRECTS)
          throw new SafeFetchError("Too many redirects", "too_many_redirects");
        let next: URL | null = null;
        try {
          next = screenUrl(new URL(header(raw.headers, "location"), current).toString());
        } catch {
          next = null;
        }
        if (!next) throw new SafeFetchError("Redirect to a refused URL", "blocked_url");
        redirects.push(next.toString());
        current = next;
        continue;
      }
      const contentType = header(raw.headers, "content-type");
      if (contentType && !ALLOWED_TYPES.test(contentType))
        throw new SafeFetchError(`Refused content type ${contentType}`, "bad_type");
      let body: Buffer;
      try {
        const cap = /pdf/i.test(contentType) && options.maxBytes == null ? SAFE_FETCH_MAX_PDF_BYTES : maxBytes;
        body = await readCapped(raw, cap);
      } catch (error) {
        if (error instanceof SafeFetchError) throw error;
        if (controller.signal.aborted) throw new SafeFetchError("Timed out", "timeout");
        throw new SafeFetchError(error instanceof Error ? error.message : "Read failed", "network");
      }
      const isPdf = /pdf/i.test(contentType);
      return {
        url: current.toString(),
        status: raw.status,
        ok: raw.status >= 200 && raw.status < 300,
        contentType,
        text: isPdf ? body.toString("latin1") : body.toString("utf8"),
        redirects,
      };
    }
  } finally {
    clearTimeout(timer);
  }
}

/** JSON convenience wrapper with the same protections. */
export async function safeFetchJson<T>(
  url: string,
  options: FetchOptions = {},
): Promise<{ status: number; ok: boolean; data: T | null }> {
  const response = await safeFetch(url, { ...options, accept: "application/json" });
  if (!response.ok) return { status: response.status, ok: false, data: null };
  try {
    return { status: response.status, ok: true, data: JSON.parse(response.text) as T };
  } catch {
    return { status: response.status, ok: false, data: null };
  }
}
