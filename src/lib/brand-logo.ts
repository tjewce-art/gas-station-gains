/**
 * Brand logos for places and cooler products (DEC-065, owner 2026-12-16: "as many brand logos as
 * possible"). Files come from Wikimedia Commons (free or public-domain files only) via
 * scripts/logos/fetch.mjs, with source and licence in public/logos/manifest.json. Logos identify
 * the brand only; they never imply the brand endorses GSG or that a menu was confirmed.
 */
import { recognizedChain } from "./chains.ts";
import { LOGO_FILES } from "./brand-logos.generated.ts";

/** Brands outside the chain list: fuel, pharmacies and the product brands on cooler items. */
const OTHER: [string, RegExp][] = [
  ["shell", /\bshell\b/], ["exxon", /\bexxon/], ["mobil", /\bmobil\b/], ["sunoco", /\bsunoco\b/],
  ["bp", /\bbp\b/], ["citgo", /\bcitgo\b/], ["valero", /\bvalero\b/], ["gulf", /\bgulf\b/],
  ["getty", /\bgetty\b/], ["cvs", /\bcvs\b/], ["walgreens", /walgreens/], ["rite-aid", /rite\s*aid/],
  ["core-power", /core\s*power/], ["fairlife", /fairlife/], ["premier-protein", /premier\s*protein/],
  ["pure-protein", /pure\s*protein/], ["chomps", /\bchomps\b/], ["starkist", /starkist/],
  ["sabra", /\bsabra\b/], ["quest", /\bquest\b/], ["planters", /planters/], ["oikos", /\boikos\b/],
  ["nesquik", /nesquik/], ["muscle-milk", /muscle\s*milk/], ["lunchables", /lunchables/],
  ["jack-links", /jack\s*link/], ["good-culture", /good\s*culture/], ["eggland", /eggland/],
  ["dannon", /dannon/], ["built", /\bbuilt\b/], ["blue-diamond", /blue\s*diamond/],
  ["barebells", /barebells/], ["babybel", /babybel/], ["chobani", /chobani/], ["kind", /\bkind\b.*\bbar\b/],
  ["clif", /\bclif\b/], ["rxbar", /\brx\s*bar/], ["slim-jim", /slim\s*jim/], ["oscar-mayer", /oscar\s*mayer/],
];

/** Logo file for a place or product name, or null when GSG has none. */
export function brandLogo(name: string, brand = "", files: Record<string, string> = LOGO_FILES): string | null {
  const chain = recognizedChain(name, brand);
  if (chain && files[chain]) return files[chain];
  const text = `${brand} ${name}`.toLowerCase();
  for (const [slug, test] of OTHER) if (test.test(text) && files[slug]) return files[slug];
  return null;
}
