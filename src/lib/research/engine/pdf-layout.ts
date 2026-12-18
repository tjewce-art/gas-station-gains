/**
 * Position-aware reading of nutrition tables in PDFs (DEC-063).
 *
 * Many chains publish their nutrition guide as a designed table: column headings printed
 * sideways, each value in its own positioned cell, long dish names wrapped onto a second line
 * (e.g. Dunkin's "Sausage, Egg and Cheese on / English Muffin"). Reading such a PDF line by line
 * gives one cell per line and no rows. Here a small interpreter of the PDF content stream tracks
 * the graphics and text matrices, so every piece of text gets its position on the page; rows are
 * rebuilt from positions, numeric columns are found by their x positions, and each column is
 * named by the heading that sits above it. Nothing here is specific to one chain.
 *
 * Dependency-free (TST-SEC-08): content streams are inflated with the runtime's zlib as in pdf.ts.
 */
import type { EngineItem, Nutrients } from "./structured.ts";

export type Span = { x: number; y: number; text: string; vertical: boolean; size: number };
type M = [number, number, number, number, number, number];

const I: M = [1, 0, 0, 1, 0, 0];
function mul(a: M, b: M): M {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ];
}

function inflate(data: Buffer): Buffer | null {
  const zlib = (
    globalThis.process as unknown as
      | { getBuiltinModule?: (id: string) => { inflateSync(b: Buffer): Buffer } | undefined }
      | undefined
  )?.getBuiltinModule?.("node:zlib");
  return zlib ? zlib.inflateSync(data) : null;
}

function pdfString(raw: string): string {
  return raw
    .replace(/\\([nrtbf()\\])/g, (_, c: string) => ({ n: " ", r: " ", t: " ", b: "", f: "", "(": "(", ")": ")", "\\": "\\" })[c] ?? c)
    .replace(/\\(\d{1,3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)))
    .replace(/\\\r?\n/g, "");
}

function hexText(h: string): string {
  const clean = h.replace(/\s+/g, "");
  const step = clean.length % 4 === 0 && /^(00[2-7][0-9a-f])+$/i.test(clean.slice(0, 8)) ? 4 : 2;
  let out = "";
  for (let i = 0; i + step <= clean.length; i += step) out += String.fromCharCode(parseInt(clean.slice(i, i + step), 16));
  return out;
}

type Tok = { t: "num"; v: number } | { t: "str"; v: string } | { t: "arr"; v: (string | number)[] } | { t: "op"; v: string } | { t: "other" };

/** Tokens of one content stream (operands and operators). */
function* tokens(s: string): Generator<Tok> {
  let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (c === " " || c === "\n" || c === "\r" || c === "\t" || c === "\f" || c === "\0") {
      i += 1;
      continue;
    }
    if (c === "%") {
      while (i < n && s[i] !== "\n" && s[i] !== "\r") i += 1;
      continue;
    }
    if (c === "(") {
      let depth = 1;
      let j = i + 1;
      let out = "";
      while (j < n && depth > 0) {
        const ch = s[j];
        if (ch === "\\") {
          out += ch + (s[j + 1] ?? "");
          j += 2;
          continue;
        }
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) break;
        }
        out += ch;
        j += 1;
      }
      yield { t: "str", v: pdfString(out) };
      i = j + 1;
      continue;
    }
    if (c === "<" && s[i + 1] === "<") {
      // Dictionaries (inline images, marked content) carry no text positions.
      let depth = 0;
      let j = i;
      while (j < n) {
        if (s[j] === "<" && s[j + 1] === "<") {
          depth += 1;
          j += 2;
        } else if (s[j] === ">" && s[j + 1] === ">") {
          depth -= 1;
          j += 2;
          if (depth === 0) break;
        } else j += 1;
      }
      i = j;
      yield { t: "other" };
      continue;
    }
    if (c === "<") {
      const j = s.indexOf(">", i);
      if (j < 0) break;
      yield { t: "str", v: hexText(s.slice(i + 1, j)) };
      i = j + 1;
      continue;
    }
    if (c === "[") {
      const parts: (string | number)[] = [];
      let j = i + 1;
      while (j < n && s[j] !== "]") {
        const ch = s[j];
        if (ch === "(") {
          let depth = 1;
          let k = j + 1;
          let out = "";
          while (k < n && depth > 0) {
            const x = s[k];
            if (x === "\\") {
              out += x + (s[k + 1] ?? "");
              k += 2;
              continue;
            }
            if (x === "(") depth += 1;
            else if (x === ")") {
              depth -= 1;
              if (depth === 0) break;
            }
            out += x;
            k += 1;
          }
          parts.push(pdfString(out));
          j = k + 1;
        } else if (ch === "<") {
          const k = s.indexOf(">", j);
          if (k < 0) break;
          parts.push(hexText(s.slice(j + 1, k)));
          j = k + 1;
        } else if (/[-+.\d]/.test(ch)) {
          let k = j + 1;
          while (k < n && /[\d.]/.test(s[k])) k += 1;
          parts.push(Number(s.slice(j, k)));
          j = k;
        } else j += 1;
      }
      yield { t: "arr", v: parts };
      i = j + 1;
      continue;
    }
    if (c === "/") {
      let j = i + 1;
      while (j < n && !/[\s/[\]()<>{}%]/.test(s[j])) j += 1;
      i = j;
      yield { t: "other" };
      continue;
    }
    if (/[-+.\d]/.test(c)) {
      let j = i + 1;
      while (j < n && /[\d.]/.test(s[j])) j += 1;
      const v = Number(s.slice(i, j));
      i = j;
      yield Number.isFinite(v) ? { t: "num", v } : { t: "other" };
      continue;
    }
    if (/[A-Za-z'"*]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z*'"\d]/.test(s[j])) j += 1;
      const op = s.slice(i, j);
      i = j;
      if (op === "BI") {
        // Inline image data: skip to its end.
        const end = s.indexOf("EI", i);
        i = end < 0 ? n : end + 2;
        continue;
      }
      yield { t: "op", v: op };
      continue;
    }
    i += 1;
  }
}

/** Positioned text of one decoded content stream. */
export function streamSpans(content: string): Span[] {
  const spans: Span[] = [];
  let ctm: M = I;
  const stack: M[] = [];
  let tm: M = I;
  let lm: M = I;
  let leading = 0;
  let size = 1;
  let nums: number[] = [];
  let current: Span | null = null;
  const end = () => {
    if (current && current.text.trim()) spans.push({ ...current, text: current.text.replace(/\s+/g, " ").trim() });
    current = null;
  };
  const show = (text: string) => {
    if (!current) {
      const m = mul(tm, ctm);
      const scale = Math.hypot(m[2], m[3]) || 1;
      current = { x: m[4], y: m[5], text: "", vertical: Math.abs(m[1]) > Math.abs(m[0]), size: size * scale };
    }
    current.text += text;
  };
  const moveTo = (tx: number, ty: number) => {
    lm = mul([1, 0, 0, 1, tx, ty], lm);
    tm = lm;
    end();
  };
  for (const tok of tokens(content)) {
    if (tok.t === "num") {
      nums.push(tok.v);
      continue;
    }
    if (tok.t === "str" || tok.t === "arr") {
      // Operands of a text-showing operator; shown when the operator arrives.
      (nums as unknown as (string | number | (string | number)[])[]).push(tok.t === "str" ? tok.v : tok.v);
      continue;
    }
    if (tok.t === "other") continue;
    const op = tok.v;
    const args = nums as unknown as (number | string | (string | number)[])[];
    const num = (k: number) => Number(args[args.length - k]);
    switch (op) {
      case "q":
        stack.push(ctm);
        break;
      case "Q":
        end();
        ctm = stack.pop() ?? I;
        break;
      case "cm":
        if (args.length >= 6) ctm = mul([num(6), num(5), num(4), num(3), num(2), num(1)], ctm);
        break;
      case "BT":
        tm = I;
        lm = I;
        break;
      case "ET":
        end();
        break;
      case "Tf":
        if (args.length >= 1) size = Math.abs(num(1)) || size;
        break;
      case "TL":
        if (args.length >= 1) leading = num(1);
        break;
      case "Tm":
        if (args.length >= 6) {
          lm = [num(6), num(5), num(4), num(3), num(2), num(1)];
          tm = lm;
          end();
        }
        break;
      case "Td":
        if (args.length >= 2) moveTo(num(2), num(1));
        break;
      case "TD":
        if (args.length >= 2) {
          leading = -num(1);
          moveTo(num(2), num(1));
        }
        break;
      case "T*":
        moveTo(0, -leading);
        break;
      case "Tj":
      case "'":
      case '"': {
        if (op !== "Tj") moveTo(0, -leading);
        const s = args[args.length - 1];
        if (typeof s === "string") show(s);
        break;
      }
      case "TJ": {
        const a = args[args.length - 1];
        if (Array.isArray(a)) for (const p of a) {
          if (typeof p === "string") show(p);
          else if (p < -180) show(" ");
        }
        break;
      }
      default:
        break;
    }
    nums = [];
  }
  end();
  return spans;
}

/** Positioned text of every content stream (one stream is usually one page). */
export function pdfPages(latin1: string, maxStreams = 400): Span[][] {
  const pages: Span[][] = [];
  const re = /<<([\s\S]{0,600}?)>>\s*stream\r?\n/g;
  let m: RegExpExecArray | null;
  let count = 0;
  while ((m = re.exec(latin1)) && count < maxStreams) {
    const start = m.index + m[0].length;
    const stop = latin1.indexOf("endstream", start);
    if (stop < 0) break;
    re.lastIndex = stop;
    const dict = m[1];
    if (/\/(Subtype\s*\/Image|FontFile|Length1)/.test(dict)) continue;
    let body = latin1.slice(start, stop).replace(/\r?\n$/, "");
    if (/FlateDecode/.test(dict)) {
      try {
        const out = inflate(Buffer.from(body, "latin1"));
        if (!out) continue;
        body = out.toString("latin1");
      } catch {
        continue;
      }
    } else if (/\/Filter/.test(dict)) continue;
    if (!/\b(Tj|TJ)\b/.test(body)) continue;
    count += 1;
    const spans = streamSpans(body);
    if (spans.length) pages.push(spans);
  }
  return pages;
}

const NUMBER = /^<?\s?\d[\d,]*(?:\.\d+)?\s*(?:g|mg)?$/i;
function value(text: string): number {
  return Number(text.replace(/[<,\s]|g$|mg$/gi, "")) || 0;
}

const HEADINGS: [RegExp, keyof Nutrients | "skip"][] = [
  [/calories from fat|fat cal/i, "skip"],
  [/sat(urated)?\.? fat|trans/i, "skip"],
  [/total fat|^fat\b|\bfat \(g\)/i, "f"],
  [/cholesterol/i, "skip"],
  [/sodium/i, "sodium"],
  [/carb/i, "c"],
  [/fiber|fibre/i, "fiber"],
  [/sugar/i, "skip"],
  [/protein/i, "p"],
  [/^calories\b|^cal\b|kcal|energy/i, "cal"],
  [/vitamin|calcium|iron|potassium|caffeine|serving|weight/i, "skip"],
];

function headingOf(text: string): keyof Nutrients | "skip" | null {
  if (text.length > 34) return null;
  for (const [re, col] of HEADINGS) if (re.test(text)) return col;
  return null;
}

function plausible(n: Nutrients) {
  if (n.cal == null || n.cal <= 0 || n.cal > 4000) return false;
  const limit = n.cal * 1.35 + 25;
  if (n.f != null && n.f * 9 > limit) return false;
  if (n.c != null && n.c * 4 > limit) return false;
  if (n.p != null && n.p * 4 > limit) return false;
  if (n.f != null && n.c != null && n.p != null && n.f * 9 + n.c * 4 + n.p * 4 > limit + 40) return false;
  return true;
}

/**
 * Nutrition rows of one page laid out as a table. A data row has at least four numeric cells;
 * columns are the x positions of numeric cells, each named by the nearest heading cell above the
 * rows (sideways or not). A text-only line close below a data row, starting where its name starts,
 * continues that name; another text-only line is a section heading (the item's category).
 */
export function layoutRows(spans: Span[]): EngineItem[] {
  const flat = spans.filter((s) => !s.vertical);
  if (flat.length < 20) return [];
  // Rows: cluster by y (top of the page first).
  const sorted = [...flat].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: { y: number; cells: Span[] }[] = [];
  for (const span of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - span.y) <= Math.max(1.5, span.size * 0.35)) row.cells.push(span);
    else rows.push({ y: span.y, cells: [span] });
  }
  for (const row of rows) row.cells.sort((a, b) => a.x - b.x);
  const isData = (row: { cells: Span[] }) => row.cells.filter((c) => NUMBER.test(c.text)).length >= 4;
  const data = rows.filter(isData);
  if (data.length < 3) return [];

  // Numeric columns by x (right-aligned numbers start at slightly different x: tolerance).
  const xs = data.flatMap((r) => r.cells.filter((c) => NUMBER.test(c.text)).map((c) => c.x)).sort((a, b) => a - b);
  const columns: number[][] = [];
  for (const x of xs) {
    const col = columns[columns.length - 1];
    if (col && x - col[col.length - 1] <= 9) col.push(x);
    else columns.push([x]);
  }
  const centres = columns.filter((c) => c.length >= Math.max(2, data.length * 0.3)).map((c) => c.reduce((a, b) => a + b, 0) / c.length);
  if (centres.length < 4) return [];
  const pitch = Math.min(...centres.slice(1).map((c, i) => c - centres[i]));

  // Headings: any span naming a nutrient, matched to the nearest column by x.
  const top = data[0].y;
  const heads = spans
    .filter((s) => s.y >= top - 2 || s.vertical)
    .map((s) => ({ x: s.x, col: headingOf(s.text) }))
    .filter((h): h is { x: number; col: keyof Nutrients | "skip" } => h.col != null);
  if (!heads.some((h) => h.col === "cal") || !heads.some((h) => h.col === "p")) return [];
  const named: (keyof Nutrients | "skip" | null)[] = centres.map((cx) => {
    let best: { d: number; col: keyof Nutrients | "skip" } | null = null;
    for (const h of heads) {
      const d = Math.abs(h.x - cx);
      if (d <= pitch * 0.75 && (!best || d < best.d)) best = { d, col: h.col };
    }
    return best?.col ?? null;
  });
  if (!named.includes("cal") || !named.includes("p")) return [];

  const out: EngineItem[] = [];
  let category: string | null = null;
  let last: { item: EngineItem; y: number; nameX: number } | null = null;
  const rowGap = (() => {
    const gaps = data.slice(1).map((r, i) => data[i].y - r.y).filter((g) => g > 0).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)] ?? 10;
  })();
  for (const row of rows) {
    // Above the table: titles and column headings; a line just above the first row is its section.
    if (row.y > top + 2 && !isData(row) && row.y - top > rowGap * 2.2) continue;
    if (isData(row)) {
      const firstNum = Math.min(...row.cells.filter((c) => NUMBER.test(c.text)).map((c) => c.x));
      const textCells = row.cells.filter((c) => c.x < firstNum - 1 && !NUMBER.test(c.text));
      if (!textCells.length) continue;
      const nameCell = textCells[0];
      const n: Nutrients = { cal: null, p: null, c: null, f: null, fiber: null, sodium: null };
      for (const cell of row.cells) {
        if (!NUMBER.test(cell.text)) continue;
        let k = -1;
        let d = Infinity;
        centres.forEach((cx, i) => {
          const dd = Math.abs(cell.x - cx);
          if (dd < d) {
            d = dd;
            k = i;
          }
        });
        const col = k >= 0 && d <= pitch * 0.5 ? named[k] : null;
        if (col && col !== "skip" && n[col] == null) n[col] = value(cell.text);
      }
      const item: EngineItem = { name: nameCell.text, price: null, nutrition: n, category, description: null, via: "pdf" };
      out.push(item);
      last = { item, y: row.y, nameX: nameCell.x };
      continue;
    }
    // Text-only line: continuation of the name above, or a section heading.
    const text = row.cells.map((c) => c.text).join(" ").trim();
    if (!text || NUMBER.test(text)) continue;
    if (last && last.y - row.y < rowGap * 0.95 && Math.abs(row.cells[0].x - last.nameX) <= 3 && row.cells[0].x < centres[0]) {
      last.item.name = `${last.item.name} ${row.cells.filter((c) => c.x < centres[0] - 1).map((c) => c.text).join(" ")}`.replace(/\s+/g, " ").trim();
      last.y = row.y;
      continue;
    }
    if (text.length <= 40 && /[A-Za-z]{3}/.test(text) && row.cells[0].x < centres[0]) category = text;
    last = null;
  }
  return out
    .map((item) => ({ ...item, name: item.name.replace(/[®™*†‡]+/g, "").replace(/\s+/g, " ").trim() }))
    .filter((item) => item.name.length >= 3 && item.name.length <= 90 && item.nutrition && plausible(item.nutrition));
}

/** All nutrition rows of a PDF read by position (empty when no page is a nutrition table). */
export function layoutNutritionRows(latin1: string): EngineItem[] {
  return pdfPages(latin1).flatMap((page) => layoutRows(page));
}
