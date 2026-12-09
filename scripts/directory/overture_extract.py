"""Extract one US state's food-related places from an Overture Maps release (DEC-047).

Reads the public Parquet files over HTTPS range requests (no DuckDB extension, no account):
row groups are pruned by their bbox statistics, rows are kept when their first address is in
the state and their taxonomy is food, fuel, convenience or a food store. Output: a JSON list of
lean records (only fields GSG uses) for scripts/directory/import-overture.ts.

Usage: python3 -I scripts/directory/overture_extract.py NY -79.77 40.49 -71.85 45.02 out.json [release]
Set REQUESTS_CA_BUNDLE when a proxy CA is needed.
"""
import io, json, os, re, sys, time
import requests
import pyarrow.parquet as pq
import pyarrow as pa

BUCKET = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com"
RELEASE = sys.argv[7] if len(sys.argv) > 7 else "2026-11-18.0"
S = requests.Session()
S.verify = os.environ.get("REQUESTS_CA_BUNDLE", True)
BYTES = {"n": 0}


class RangeFile(io.RawIOBase):
    def __init__(self, url, size):
        self.url, self.size, self.pos = url, size, 0
        self.cache = {}

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos

    def read(self, n=-1):
        if n is None or n < 0:
            n = self.size - self.pos
        if n == 0:
            return b""
        end = min(self.size, self.pos + n) - 1
        for attempt in range(4):
            try:
                r = S.get(self.url, headers={"Range": f"bytes={self.pos}-{end}"}, timeout=120)
                r.raise_for_status()
                break
            except Exception:
                if attempt == 3:
                    raise
                time.sleep(2 * (attempt + 1))
        data = r.content
        BYTES["n"] += len(data)
        self.pos += len(data)
        return data

    def readinto(self, b):
        d = self.read(len(b))
        b[: len(d)] = d
        return len(d)


def files():
    xml = S.get(f"{BUCKET}/?list-type=2&prefix=release/{RELEASE}/theme=places/type=place/", timeout=60).text
    keys = re.findall(r"<Key>([^<]+)</Key>", xml)
    sizes = [int(x) for x in re.findall(r"<Size>(\d+)</Size>", xml)]
    return [(f"{BUCKET}/{k}", s) for k, s in zip(keys, sizes) if k.endswith(".parquet")]


def stats_bbox(rg, names):
    out = {}
    for i in range(rg.num_columns):
        c = rg.column(i)
        if c.path_in_schema in names and c.statistics is not None and c.statistics.has_min_max:
            out[c.path_in_schema] = (c.statistics.min, c.statistics.max)
    return out


COLS = ["id", "names", "basic_category", "taxonomy", "confidence", "websites", "phones", "addresses", "brand", "bbox", "operating_status"]


def main():
    state, x0, y0, x1, y1, path = sys.argv[1], *map(float, sys.argv[2:6]), sys.argv[6]
    out = []
    for url, size in files():
        f = pq.ParquetFile(RangeFile(url, size))
        md = f.metadata
        cols = [c for c in COLS if c in set(f.schema_arrow.names)]
        for g in range(md.num_row_groups):
            st = stats_bbox(md.row_group(g), {"bbox.xmin", "bbox.xmax", "bbox.ymin", "bbox.ymax"})
            if len(st) < 4 or st["bbox.xmax"][1] < x0 or st["bbox.xmin"][0] > x1 or st["bbox.ymax"][1] < y0 or st["bbox.ymin"][0] > y1:
                continue
            for r in f.read_row_group(g, columns=cols).to_pylist():
                b = r["bbox"]
                if not (x0 <= b["xmin"] <= x1 and y0 <= b["ymin"] <= y1):
                    continue
                a = (r.get("addresses") or [None])[0] or {}
                if a.get("region") != f"US-{state}":
                    continue
                h = (r.get("taxonomy") or {}).get("hierarchy") or []
                if not h or not (h[0] == "food_and_drink" or (len(h) > 1 and h[1] in ("fueling_station", "convenience_store", "food_and_beverage_store"))):
                    continue
                br = r.get("brand") or {}
                out.append({"id": r["id"], "name": (r.get("names") or {}).get("primary"), "h": h, "cat": r.get("basic_category"),
                            "conf": r.get("confidence"), "web": (r.get("websites") or [None])[0], "phone": (r.get("phones") or [None])[0],
                            "addr": a.get("freeform"), "locality": a.get("locality"), "postcode": a.get("postcode"),
                            "brand": (br.get("names") or {}).get("primary"), "brand_wd": br.get("wikidata"),
                            "lat": b["ymin"], "lng": b["xmin"], "status": r.get("operating_status")})
        print(f"{url.rsplit('/', 1)[1][:12]} read {BYTES['n'] / 1e6:.0f} MB, kept {len(out)}", file=sys.stderr, flush=True)
    with open(path, "w") as fh:
        json.dump(out, fh)
    print(f"kept {len(out)} records, read {BYTES['n'] / 1e6:.0f} MB, release {RELEASE}")


if __name__ == "__main__":
    main()
