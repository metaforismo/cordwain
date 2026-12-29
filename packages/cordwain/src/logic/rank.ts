import { plain } from "./collection";

export interface Match {
  /** Higher is better. */
  readonly score: number;
  /** Which letters were found, for marking them. */
  readonly at: readonly number[];
}

/**
 * How well a label answers what was typed. All letters have to appear in order.
 * The start of a word counts most, then the first letters of several words, then letters side by side, then short labels.
 */
export function match(query: string, label: string): Match | null {
  const wanted = plain(query).replace(/\s+/g, "");
  if (!wanted) return { score: 0, at: [] };
  // One letter for one letter, so that the places are right in the label as written.
  const letters = [...label];
  const text = letters.map((c) => plain(c)[0] ?? c);
  const starts = letters.map((c, i) => i === 0 || /[\s\-_/.:]/.test(letters[i - 1]!) || (/\p{Lu}/u.test(c) && /\p{Ll}/u.test(letters[i - 1]!)));
  const phrase = plain(query).trim();
  const run = (from: number) => Array.from({ length: phrase.length }, (_, i) => from + i);
  const joined = text.join("");
  let inside = -1;
  for (let i = joined.indexOf(phrase); i >= 0; i = joined.indexOf(phrase, i + 1)) {
    if (starts[i]) return { score: 1000 + (i === 0 ? 500 : 300) - label.length, at: run(i) };
    if (inside < 0) inside = i;
  }
  const spread = letterByLetter(wanted, text, starts);
  // In the middle of a word it counts for less than the first letters of two words.
  const middle = inside < 0 ? -Infinity : phrase.length * 20;
  if (!spread || middle > spread.score) return inside < 0 ? null : { score: middle - label.length * 0.1, at: run(inside) };
  return { score: spread.score - label.length * 0.1, at: spread.at };
}

function letterByLetter(wanted: string, text: readonly string[], starts: readonly boolean[]): Match | null {
  // Prefers the start of a word when the letter is at one further on.
  const at: number[] = [];
  let from = 0;
  let score = 0;
  for (const [n, letter] of [...wanted].entries()) {
    let found = text.indexOf(letter, from);
    if (found < 0) return null;
    if (!(n > 0 && found === from)) {
      const rest = [...wanted].slice(n + 1);
      for (let i = found; i < text.length; i++) {
        if (text[i] === letter && starts[i] && contains(text, rest, i + 1)) {
          found = i;
          break;
        }
      }
    }
    score += starts[found] ? 30 : found === from && n > 0 ? 15 : 0;
    score -= Math.min(10, found - from);
    at.push(found);
    from = found + 1;
  }
  return { score, at };
}

function contains(text: readonly string[], letters: readonly string[], from: number): boolean {
  for (const letter of letters) {
    const found = text.indexOf(letter, from);
    if (found < 0) return false;
    from = found + 1;
  }
  return true;
}
