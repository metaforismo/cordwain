/**
 * Draws the path of an icon without a drawing library: every curve becomes short straight pieces, and each piece is a
 * thin view. Reads the path commands of SVG.
 */
import { kitError } from "./kit";

export interface Piece {
  /** Middle, length and angle in radians, on the grid of the path. */
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly angle: number;
}

type Point = readonly [number, number];
const NUMBERS: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const bad = (why: string) => kitError("CWK002", `The path of an icon could not be drawn: ${why}. Give the d of an SVG path, at most 2000 letters.`);

function read(path: string): { readonly command: string; readonly values: readonly number[] }[] {
  if (path.length > 2000) throw bad("it is too long");
  const steps: { command: string; values: number[] }[] = [];
  let at = 0;
  let command = "";
  const space = () => {
    while (at < path.length && /[\s,]/.test(path[at]!)) at++;
  };
  const number = (flag: boolean): number => {
    space();
    const found = (flag ? /^[01]/ : /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i).exec(path.slice(at, at + 40))?.[0];
    if (found === undefined) throw bad(`a number is missing at letter ${at + 1}`);
    at += found.length;
    return Number(found);
  };
  for (space(); at < path.length; space()) {
    if (/[a-z]/i.test(path[at]!)) command = path[at++]!;
    else if (!command || command.toUpperCase() === "Z") throw bad(`there is no command at letter ${at + 1}`);
    const count = NUMBERS[command.toUpperCase()];
    if (count === undefined) throw bad(`there is no command "${command}"`);
    // In an arc the two flags may be written without a space: "a1 1 0 011 1".
    steps.push({ command, values: Array.from({ length: count }, (_, i) => number(command.toUpperCase() === "A" && (i === 3 || i === 4))) });
    // What follows a "move to" without a letter is a line.
    if (command === "M") command = "L";
    else if (command === "m") command = "l";
    if (steps.length > 200) throw bad("it has too many commands");
  }
  return steps;
}

/** An arc of SVG, as points: the centre is found from the two ends and the radii. */
function arc(from: Point, [rx0, ry0, turn, large, sweep, x, y]: readonly number[], add: (p: Point) => void): void {
  let rx = Math.abs(rx0!);
  let ry = Math.abs(ry0!);
  if (!rx || !ry) return add([x!, y!]);
  const phi = (turn! * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const dx = (from[0] - x!) / 2;
  const dy = (from[1] - y!) / 2;
  const px = cos * dx + sin * dy;
  const py = -sin * dx + cos * dy;
  const grow = Math.sqrt(Math.max(1, px ** 2 / rx ** 2 + py ** 2 / ry ** 2));
  rx *= grow;
  ry *= grow;
  const top = rx ** 2 * ry ** 2 - rx ** 2 * py ** 2 - ry ** 2 * px ** 2;
  const bottom = rx ** 2 * py ** 2 + ry ** 2 * px ** 2;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / (bottom || 1)));
  const cx = (k * rx * py) / ry;
  const cy = (-k * ry * px) / rx;
  const centre: Point = [cos * cx - sin * cy + (from[0] + x!) / 2, sin * cx + cos * cy + (from[1] + y!) / 2];
  const start = Math.atan2((py - cy) / ry, (px - cx) / rx);
  let way = Math.atan2((-py - cy) / ry, (-px - cx) / rx) - start;
  if (sweep && way < 0) way += 2 * Math.PI;
  if (!sweep && way > 0) way -= 2 * Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(way) / (Math.PI / 9)));
  for (let i = 1; i <= steps; i++) {
    const t = start + (way * i) / steps;
    add([centre[0] + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, centre[1] + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]);
  }
}

/** The path as lines through points. A new line starts at every "move to". */
export function points(path: string): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] = [];
  let here: Point = [0, 0];
  let first: Point = [0, 0];
  /** The second control point of the last curve, for the smooth commands. */
  let handle: Point | null = null;
  const add = (to: Point) => {
    line.push(to);
    here = to;
  };
  for (const { command, values } of read(path)) {
    const kind = command.toUpperCase();
    const relative = command !== kind;
    const [ox, oy] = relative ? here : [0, 0];
    const at = (i: number): Point => [values[i]! + ox, values[i + 1]! + oy];
    if (kind === "M") {
      first = at(0);
      lines.push((line = []));
      add(first);
    } else if (kind === "Z") {
      add(first);
      lines.push((line = [first]));
    } else if (kind === "L") add(at(0));
    else if (kind === "H") add([values[0]! + ox, here[1]]);
    else if (kind === "V") add([here[0], values[0]! + oy]);
    else if (kind === "A") arc(here, [...values.slice(0, 5), ...at(5)], add);
    else {
      const from = here;
      const smooth: Point = handle ? [2 * here[0] - handle[0], 2 * here[1] - handle[1]] : here;
      const cubic = kind === "C" || kind === "S";
      const a: Point = kind === "C" || kind === "Q" ? at(0) : smooth;
      const b: Point = kind === "C" ? at(2) : kind === "S" ? at(0) : a;
      const end = at(values.length - 2);
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const u = 1 - t;
        const mix = (n: 0 | 1) => (cubic ? u ** 3 * from[n] + 3 * u * u * t * a[n] + 3 * u * t * t * b[n] + t ** 3 * end[n] : u * u * from[n] + 2 * u * t * a[n] + t * t * end[n]);
        add([mix(0), mix(1)]);
      }
      handle = cubic ? b : a;
      continue;
    }
    handle = null;
  }
  return lines.filter((l) => l.length > 1);
}

const made = new Map<string, readonly Piece[]>();

export function pieces(path: string): readonly Piece[] {
  let found = made.get(path);
  if (found) return found;
  const out: Piece[] = [];
  for (const line of points(path)) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      out.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, length: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) });
    }
  }
  if (out.length > 500) throw bad("it has too many pieces");
  found = out;
  // Paths come from the program, but a program can make them up without end.
  if (made.size > 200) made.clear();
  made.set(path, found);
  return found;
}
