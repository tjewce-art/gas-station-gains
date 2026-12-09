/**
 * PDF menu and nutrition document text extraction (OC-8 §2; DEC-037).
 *
 * Dependency-free: inflates FlateDecode content streams and reads text-showing
 * operators (Tj, TJ, ', "), breaking lines on text-positioning operators. Fonts
 * with custom (CID) encodings may not decode; such documents report little text
 * and are classified, not guessed. `nutritionRows` reads generic nutrition tables
 * (a header naming Calories/Protein/... followed by rows of numbers).
 */
import type { EngineItem, Nutrients } from "./structured.ts";

/**
 * zlib from the Node runtime, looked up at call time so that nothing bundled for
 * the browser imports a Node built-in (TST-SEC-08). Research runs on the server only.
 */
function inflate(data: Buffer): Buffer | null {
  const zlib = (globalThis.process as unknown as { getBuiltinModule?: (id: string) => { inflateSync(b: Buffer): Buffer } | undefined } | undefined)?.getBuiltinModule?.("node:zlib");
  return zlib ? zlib.inflateSync(data) : null;
}

function unescapePdfString(s: string) {
  return s
    .replace(/\\([nrtbf()\\])/g, (_, c: string) => ({ n: "\n", r: "\r", t: "\t", b: "", f: "", "(": "(", ")": ")", "\\": "\\" })[c] ?? c)
    .replace(/\\(\d{1,3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)));
}

function hexString(h: string) {
  const clean = h.replace(/\s+/g, "");
  let out = "";
  // Two-byte (UTF-16BE-like) strings are common in CID fonts; keep printable results only.
  const step = clean.length % 4 === 0 && /^(00[2-7][0-9a-f])+$/i.test(clean.slice(0, 8)) ? 4 : 2;
  for (let i = 0; i + step <= clean.length; i += step) out += String.fromCharCode(parseInt(clean.slice(i, i + step), 16));
  return out;
}

/** Text lines of one decoded content stream. */
export function contentText(content: string): string[] {
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    const t = line.replace(/\s+/g, " ").trim();
    if (t) lines.push(t);
    line = "";
  };
  const re = /\((?:\\.|[^\\)])*\)\s*(?:Tj|'|")|\[(?:\\.|[^\]])*\]\s*TJ|<[0-9a-fA-F\s]+>\s*Tj|\b(?:T\*|Td|TD|Tm|ET)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const op = m[0];
    if (/^(T\*|Td|TD|Tm|ET)$/.test(op)) {
      if (op === "ET" || op === "T*" || op === "TD" || op === "Tm") flush();
      else line += " ";
      continue;
    }
    if (op.startsWith("(")) line += unescapePdfString(op.slice(1, op.lastIndexOf(")")));
    else if (op.startsWith("<")) line += hexString(op.slice(1, op.indexOf(">")));
    else {
      const inner = op.slice(1, op.lastIndexOf("]"));
      for (const part of inner.matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>|-?\d+(?:\.\d+)?/g)) {
        const p = part[0];
        if (p.startsWith("(")) line += unescapePdfString(p.slice(1, -1));
        else if (p.startsWith("<")) line += hexString(p.slice(1, -1));
        else if (Number(p) < -180) line += " ";
      }
    }
  }
  flush();
  return lines;
}

/** All text lines of a PDF given as a latin1 string (as safeFetch returns PDFs). */
export function pdfLines(latin1: string, maxStreams = 400): string[] {
  const out: string[] = [];
  const re = /<<([\s\S]{0,600}?)>>\s*stream\r?\n/g;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(latin1)) && n < maxStreams) {
    const start = m.index + m[0].length;
    const end = latin1.indexOf("endstream", start);
    if (end < 0) break;
    re.lastIndex = end;
    const dict = m[1];
    if (/\/(Subtype\s*\/Image|Type\s*\/XObject\s*\/Subtype\s*\/Image|FontFile|Length1)/.test(dict)) continue;
    n += 1;
    let body = latin1.slice(start, end).replace(/\r?\n$/, "");
    if (/FlateDecode/.test(dict)) {
      try {
        const inflated = inflate(Buffer.from(body, "latin1"));
        if (!inflated) continue;
        body = inflated.toString("latin1");
      } catch {
        continue;
      }
    } else if (/\/Filter/.test(dict)) continue;
    if (!/\b(Tj|TJ)\b/.test(body)) continue;
    out.push(...contentText(body));
  }
  return out.filter((l) => /[A-Za-z]{2}/.test(l) || /\d/.test(l));
}

const COLUMNS: [keyof Nutrients | "skip", RegExp][] = [
  ["cal", /^(calories|cal|kcal|energy)$/i],
  ["skip", /^(calories from fat|fat cal|cal from fat)/i],
  ["f", /^(total fat|fat)( \(g\))?$/i],
  ["skip", /^(sat|saturated|trans|chol|cholesterol|sugars?|added sugars?|potassium|vitamin|calcium|iron|serving|weight)/i],
  ["sodium", /^sodium/i],
  ["c", /^(total carb|carb|carbohydrates?)/i],
  ["fiber", /^(dietary fiber|fiber|fibre)/i],
  ["p", /^protein/i],
];

/** Column order from a header line such as "Calories Total Fat (g) Sat Fat ... Protein (g)". */
export function headerColumns(line: string): (keyof Nutrients | "skip")[] | null {
  if (!/calor/i.test(line) || !/protein|fat|carb/i.test(line)) return null;
  const tokens = line
    .replace(/\((?:g|mg|kcal|%|oz)\)/gi, " ")
    .replace(/\b(total|dietary|saturated|trans|added)\s+(?=\w)/gi, (m) => m.replace(/\s+/g, "_"))
    .split(/\s{2,}|\t|\||,|\s(?=(?:calories|cal\b|fat|sat|trans|chol|sodium|carb|total_|dietary_|fiber|sugars?|protein|added_))/i)
    .map((t) => t.replace(/_/g, " ").trim())
    .filter(Boolean);
  const cols: (keyof Nutrients | "skip")[] = [];
  for (const t of tokens) {
    const hit = COLUMNS.find(([, re]) => re.test(t));
    if (hit) cols.push(hit[0]);
  }
  return cols.includes("cal") && cols.length >= 3 ? cols : null;
}

/**
 * Item rows of nutrition tables: a name followed by as many numbers as the most
 * recent header has columns (one extra leading serving-size number tolerated).
 * Values are published facts from the document, never estimates.
 */
export function nutritionRows(lines: string[]): EngineItem[] {
  const out: EngineItem[] = [];
  let cols: (keyof Nutrients | "skip")[] | null = null;
  for (const line of lines) {
    const header = headerColumns(line);
    if (header) {
      cols = header;
      continue;
    }
    if (!cols) continue;
    const m = line.match(/^(.*?[A-Za-z][^\d]*?)\s+((?:<?\d+(?:\.\d+)?\s*(?:g|mg|%)?\s+){2,}<?\d+(?:\.\d+)?\s*(?:g|mg|%)?)\s*$/);
    if (!m) continue;
    const name = m[1].replace(/[®™*†]+/g, "").trim();
    if (name.length < 3 || name.length > 80) continue;
    const nums = m[2].match(/<?\d+(?:\.\d+)?/g)?.map((x) => Number(x.replace("<", ""))) ?? [];
    const offset = nums.length === cols.length + 1 ? 1 : nums.length === cols.length ? 0 : -1;
    if (offset < 0) continue;
    const n: Nutrients = { cal: null, p: null, c: null, f: null, fiber: null, sodium: null };
    cols.forEach((col, i) => {
      if (col !== "skip") n[col] = nums[i + offset];
    });
    if (n.cal == null || n.cal > 4000) continue;
    out.push({ name, price: null, nutrition: n, category: null, description: null, via: "pdf" });
  }
  return out;
}
