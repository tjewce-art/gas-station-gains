// TST-SEC-01..04: SSRF protection (register SEC-02, SEC-03).
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import zlib from "node:zlib";
import { guardedLookup, isBlockedAddress, safeFetch, SafeFetchError, screenUrl } from "../safe-fetch.ts";

test("TST-SEC-01 private, loopback, link-local, metadata and reserved addresses are blocked", () => {
  for (const ip of [
    "127.0.0.1", "127.8.9.1", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1",
    "::1", "::", "fe80::1", "fc00::1", "fd00:ec2::254", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "ff02::1", "[::1]",
  ]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
  for (const ip of ["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});

test("TST-SEC-01 URL screening refuses internal hosts, odd schemes, ports, credentials and encoded IPs", () => {
  for (const raw of [
    "http://localhost/menu", "http://127.0.0.1/", "http://2130706433/", "http://0x7f000001/", "http://017700000001/",
    "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "file:///etc/passwd", "gopher://example.com/",
    "ftp://example.com/menu.pdf", "http://example.com:8080/", "http://user:pass@example.com/", "http://intranet/",
    "http://printer.local/", "http://metadata.google.internal/", "javascript:alert(1)",
  ]) {
    assert.equal(screenUrl(raw), null, raw);
  }
  assert.equal(screenUrl("example.com/menu")?.toString(), "https://example.com/menu");
  assert.equal(screenUrl("https://www.joes-deli.com/menu")?.hostname, "www.joes-deli.com");
});

test("TST-SEC-03 the guarded lookup refuses any host that resolves to a private address, even partly", async () => {
  const resolve = (answer: { address: string; family: number }[]) =>
    new Promise<unknown>((done) => {
      guardedLookup(async () => answer)("rebind.example", { all: true }, (error: unknown, value: unknown) => done(error ?? value));
    });
  assert.ok((await resolve([{ address: "10.1.2.3", family: 4 }])) instanceof SafeFetchError);
  assert.ok((await resolve([{ address: "93.184.216.34", family: 4 }, { address: "127.0.0.1", family: 4 }])) instanceof SafeFetchError);
  assert.ok((await resolve([])) instanceof SafeFetchError);
  assert.deepEqual(await resolve([{ address: "93.184.216.34", family: 4 }]), [{ address: "93.184.216.34", family: 4 }]);
});

function response(status: number, headers: Record<string, string>, body: Buffer | string = "") {
  return { status, headers, body: Readable.from([Buffer.from(body)]) };
}

test("TST-SEC-02 a redirect to a private address is refused", async () => {
  await assert.rejects(
    safeFetch("https://public.example/menu", {
      transport: async () => response(302, { location: "http://169.254.169.254/latest/meta-data/" }),
    }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "blocked_url",
  );
});

test("TST-SEC-02 more than three redirects are refused", async () => {
  let hops = 0;
  await assert.rejects(
    safeFetch("https://public.example/a", {
      transport: async () => {
        hops += 1;
        return response(301, { location: `https://public.example/${hops}` });
      },
    }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "too_many_redirects",
  );
  assert.equal(hops, 4);
});

test("TST-SEC-03 the transport receives the guarded lookup, so the checked address is the one connected", async () => {
  let seen = false;
  await assert.rejects(
    safeFetch("https://rebind.example/", {
      resolver: async () => [{ address: "192.168.0.10", family: 4 }],
      transport: (url, lookup) =>
        new Promise((resolve, reject) => {
          lookup(url.hostname, {}, (error: unknown) => {
            seen = true;
            if (error) reject(error);
            else resolve(response(200, { "content-type": "text/html" }, "ok"));
          });
        }),
    }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "blocked_address",
  );
  assert.equal(seen, true);
});

test("TST-SEC-04 bodies over the cap are refused while streaming, including compressed bombs", async () => {
  await assert.rejects(
    safeFetch("https://public.example/big", {
      maxBytes: 1000,
      transport: async () => response(200, { "content-type": "text/html" }, "x".repeat(5000)),
    }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "too_large",
  );
  const bomb = zlib.gzipSync(Buffer.alloc(200_000, 65));
  await assert.rejects(
    safeFetch("https://public.example/bomb", {
      maxBytes: 10_000,
      transport: async () => response(200, { "content-type": "text/html", "content-encoding": "gzip" }, bomb),
    }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "too_large",
  );
});

test("TST-SEC-04 requests time out", async () => {
  await assert.rejects(
    safeFetch("https://public.example/slow", {
      timeoutMs: 50,
      transport: (_url, _lookup, signal) =>
        new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))),
    }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "timeout",
  );
});

test("TST-SEC-04 non-text content types are refused; gzip text is decoded", async () => {
  await assert.rejects(
    safeFetch("https://public.example/x", { transport: async () => response(200, { "content-type": "application/octet-stream" }, "bin") }),
    (error: unknown) => error instanceof SafeFetchError && error.code === "bad_type",
  );
  const ok = await safeFetch("https://public.example/menu", {
    transport: async () => response(200, { "content-type": "text/html", "content-encoding": "gzip" }, zlib.gzipSync("<li>Chicken gyro $9.50</li>")),
  });
  assert.equal(ok.ok, true);
  assert.match(ok.text, /Chicken gyro/);
});

test("TST-SEC-01 a real request to a loopback server is never made", async () => {
  await assert.rejects(safeFetch("http://127.0.0.1/"), (error: unknown) => error instanceof SafeFetchError && error.code === "blocked_url");
});

test("TST-SEC-04b the pure isIP matches node:net for screening inputs", async () => {
  const { isIP: nodeIsIP } = await import("node:net");
  const { isIP } = await import("../safe-fetch.ts");
  for (const value of ["1.2.3.4", "255.255.255.255", "256.1.1.1", "1.2.3.04", "01.2.3.4", "::1", "::", "fe80::1", "::ffff:127.0.0.1", "2001:db8::1", "fd00:ec2::254", "example.com", "1.2.3", "", "::ffff:7f00:1", "abc"]) {
    assert.equal(isIP(value), nodeIsIP(value), value);
  }
});
