"""First pass of the cooler catalog (DEC-054): for each staple in staples.json, list matching USDA
branded-food records (label data submitted by manufacturers) with per-serving macros.

Usage: python3 -I candidates.py <FDC branded CSV dir> <staples.json> <out.json>
Reads branded_food.csv, food.csv and food_nutrient.csv in one streaming pass each.
"""
import csv, json, re, sys

src, staples_path, out_path = sys.argv[1:4]
csv.field_size_limit(10**9)
staples = json.load(open(staples_path))
rules = [(s, re.compile(s["brand"], re.I), re.compile(s["desc"], re.I)) for s in staples]
NUTRIENTS = {"1008": "cal", "2047": "cal_alt", "1003": "p", "1005": "c", "1004": "f", "1079": "fiber", "1093": "sodium"}

branded = {}
with open(f"{src}/branded_food.csv", newline="") as fh:
    for row in csv.DictReader(fh):
        if row["market_country"] not in ("", "United States") or row["discontinued_date"]:
            continue
        owner = f'{row["brand_owner"]} {row["brand_name"]} {row["subbrand_name"]}'
        if any(b.search(owner) for _, b, _ in rules):
            branded[row["fdc_id"]] = row

foods = {}
with open(f"{src}/food.csv", newline="") as fh:
    for row in csv.DictReader(fh):
        if row["fdc_id"] in branded:
            foods[row["fdc_id"]] = row

matches = {}
for fid, row in branded.items():
    owner = f'{row["brand_owner"]} {row["brand_name"]} {row["subbrand_name"]}'
    desc = foods.get(fid, {}).get("description", "")
    for s, b, d in rules:
        if b.search(owner) and d.search(desc):
            matches.setdefault(fid, []).append(s["key"])

values = {}
with open(f"{src}/food_nutrient.csv", newline="") as fh:
    for row in csv.DictReader(fh):
        if row["fdc_id"] in matches and row["nutrient_id"] in NUTRIENTS:
            values.setdefault(row["fdc_id"], {})[NUTRIENTS[row["nutrient_id"]]] = float(row["amount"] or 0)

out = {s["key"]: [] for s in staples}
for fid, keys in matches.items():
    b, f, v = branded[fid], foods.get(fid, {}), values.get(fid, {})
    try:
        size = float(b["serving_size"])
    except ValueError:
        continue
    per = lambda k: round(v[k] * size / 100, 1) if k in v else None
    cal = per("cal") if "cal" in v else per("cal_alt")
    rec = {
        "fdcId": int(fid), "brandOwner": b["brand_owner"], "brand": b["brand_name"], "description": f.get("description", ""),
        "serving": f'{b["household_serving_fulltext"]} ({b["serving_size"]} {b["serving_size_unit"]})'.strip(),
        "upc": b["gtin_upc"], "category": b["branded_food_category"], "modified": b["modified_date"], "available": b["available_date"],
        "cal": cal, "p": per("p"), "c": per("c"), "f": per("f"), "fiber": per("fiber"), "sodium": per("sodium"),
    }
    for k in keys:
        out[k].append(rec)
for k in out:
    out[k].sort(key=lambda r: r["modified"] or "", reverse=True)
json.dump(out, open(out_path, "w"), indent=1)
print({k: len(v) for k, v in out.items()})
