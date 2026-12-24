/**
 * One list of places, real menus and typical menus together (DEC-066, owner 2026-12-21: "integrate
 * them but I don't want the results all overrun with non accurate menu places"). Places are
 * taken closest first; a typical-menu place may take at most one spot in every `every` (never the
 * first), unless no real-menu place is left. The list stops at `cap`.
 */
export type Mixed<T> = { item: T; typical: boolean };

export function mixList<T>(
  confirmed: T[],
  typical: T[],
  milesOf: (item: T) => number,
  cap = 15,
  every = 3,
): Mixed<T>[] {
  const real = [...confirmed].sort((a, b) => milesOf(a) - milesOf(b));
  const guess = [...typical].sort((a, b) => milesOf(a) - milesOf(b));
  const out: Mixed<T>[] = [];
  let guesses = 0;
  while (out.length < cap && (real.length || guess.length)) {
    const allowed = real.length === 0 || guesses + 1 <= Math.floor((out.length + 1) / every);
    const takeGuess = guess.length > 0 && allowed && (real.length === 0 || milesOf(guess[0]) <= milesOf(real[0]));
    if (takeGuess) {
      out.push({ item: guess.shift()!, typical: true });
      guesses += 1;
    } else if (real.length) {
      out.push({ item: real.shift()!, typical: false });
    } else break;
  }
  return out;
}
