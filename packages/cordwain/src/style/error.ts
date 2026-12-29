/** A mistake in a style, said so that the reader can fix it. The compiler adds file, line and column. */
export class StyleError extends Error {
  override name = "StyleError";
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

/** " Did you mean accent?" when one of the names is close, or nothing. */
export function suggest(word: string, names: Iterable<string>): string {
  if (word.length > 40) return "";
  let best = "";
  let score = Math.min(3, Math.max(1, Math.floor(word.length / 2)) + 1);
  for (const name of names) {
    const d = distance(word.toLowerCase(), name.toLowerCase());
    if (d < score) [best, score] = [name, d];
  }
  return best && ` Did you mean "${best}"?`;
}
