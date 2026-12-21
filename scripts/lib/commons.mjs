// Wikimedia Commons reader for the logo and photo libraries (DEC-065). Reads the public search
// and file pages (the API is often throttled for shared cloud addresses), one request at a time,
// at least 3 s apart, honouring Retry-After. A generic User-Agent; no personal contact details.
const UA = "GSG-media-library/1.0 (logo and dish photo library; generic client)";
const BASE = "https://commons.wikimedia.org";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;

export async function polite(url) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await sleep(Math.max(0, last + 3000 - Date.now()));
    last = Date.now();
    const res = await fetch(url, { headers: { "user-agent": UA } });
    if (res.status !== 429) return res;
    // Back off further on each refusal: a short Retry-After repeated is not enough (DEC-077).
    const wait = Math.min(Math.max(Number(res.headers.get("retry-after")) || 60, 15 * 2 ** attempt), 900);
    console.log("  waiting", wait, "s (rate limited)");
    await sleep((wait + 2) * 1000);
  }
  throw new Error(`rate limited: ${url}`);
}

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#95;/g, "_").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const text = (html) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** File titles ("File:X.svg") for a search, best first. */
export async function search(query, limit = 20) {
  const url = `${BASE}/w/index.php?${new URLSearchParams({ search: query, title: "Special:Search", ns6: "1", fulltext: "1", limit: String(limit) })}`;
  const res = await polite(url);
  if (!res.ok) throw new Error(`search ${res.status}`);
  const html = await res.text();
  return [...html.matchAll(/mw-search-result-heading"><a href="[^"]+" title="([^"]+)"/g)].map((m) => decode(m[1]));
}

/** The original file's URL, licence, author and size, read from its Commons page. */
export async function fileInfo(title) {
  const page = `${BASE}/wiki/${encodeURIComponent(title.replace(/ /g, "_")).replace(/%3A/g, ":")}`;
  const res = await polite(page);
  if (!res.ok) return null;
  const html = await res.text();
  const url = html.match(/https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^"?]+/)?.[0];
  if (!url) return null;
  // The licence and author cells may carry extra attributes (style="display:none;") and an escaped
  // underscore ("&#95;"); both forms are read (DEC-077).
  const licence = text(html.match(/licensetpl(?:&#95;|_)short"[^>]*>([^<]*)/)?.[1] ?? "");
  const authorCell = html.match(/id="fileinfotpl(?:&#95;|_)aut"[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/)?.[1];
  const info = html.match(/class="fileInfo">\(([^)]*)\)/)?.[1] ?? "";
  const dims = info.match(/([\d,]+) × ([\d,]+)/);
  const size = info.match(/file size: ([\d.]+) (KB|MB)/);
  return {
    url,
    page,
    licence: licence || "see source page",
    author: authorCell ? text(authorCell).slice(0, 160) : "see source page",
    width: dims ? Number(dims[1].replace(/,/g, "")) : 0,
    height: dims ? Number(dims[2].replace(/,/g, "")) : 0,
    bytes: size ? Number(size[1]) * (size[2] === "MB" ? 1_000_000 : 1_000) : 0,
  };
}
