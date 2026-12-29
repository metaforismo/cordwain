import type { Edit } from "./compile";

export interface SourceMap {
  version: 3;
  file: string;
  sources: string[];
  sourcesContent: string[];
  names: string[];
  mappings: string;
}

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function vlq(value: number): string {
  let n = value < 0 ? (-value << 1) | 1 : value << 1;
  let out = "";
  do {
    const digit = n & 31;
    n >>>= 5;
    out += DIGITS[n ? digit | 32 : digit];
  } while (n);
  return out;
}

/** Applies edits that do not overlap, and maps every line, and both ends of every edit, back to the source. */
export function applyEdits(code: string, edits: readonly Edit[], source: string): { code: string; map: SourceMap } {
  const lineStarts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === "\n") lineStarts.push(i + 1);
  let line = 0;
  const position = (offset: number): [number, number] => {
    while (line + 1 < lineStarts.length && lineStarts[line + 1]! <= offset) line++;
    while (lineStarts[line]! > offset) line--;
    return [line, offset - lineStarts[line]!];
  };

  let out = "";
  let mappings = "";
  let column = 0;
  let last: [column: number, line: number, sourceColumn: number] = [0, 0, 0];
  let first = true;
  const mark = (offset: number) => {
    const [l, c] = position(offset);
    mappings += `${first ? "" : ","}${vlq(column - last[0])}A${vlq(l - last[1])}${vlq(c - last[2])}`;
    last = [column, l, c];
    first = false;
  };
  const write = (text: string, from?: number) => {
    let at = 0;
    for (;;) {
      const end = text.indexOf("\n", at);
      const piece = end < 0 ? text.slice(at) : text.slice(at, end + 1);
      if (piece && from !== undefined) {
        // A mark at every word, so that a breakpoint or an error lands on the right column.
        const start = column;
        for (const word of piece.matchAll(/[\w$]+|[^\w\s]/g)) {
          column = start + word.index;
          mark(from + at + word.index);
        }
        column = start;
      }
      column += piece.length;
      if (end < 0) break;
      mappings += ";";
      [column, last[0], first] = [0, 0, true];
      at = end + 1;
    }
    out += text;
  };

  let from = 0;
  for (const edit of [...edits].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (edit.start < from) throw new Error("Two edits overlap.");
    write(code.slice(from, edit.start), from);
    if (edit.text) {
      if (edit.start < code.length) mark(edit.start);
      write(edit.text);
    }
    from = edit.end;
  }
  write(code.slice(from), from);
  return { code: out, map: { version: 3, file: source, sources: [source], sourcesContent: [code], names: [], mappings } };
}
