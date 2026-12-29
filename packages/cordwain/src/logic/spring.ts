import { reducedMotion } from "./dom";

/** The one way to say how something moves, for a thing under a finger and, through `springEase`, for a transition. */
export interface SpringOptions {
  /** Seconds until it feels arrived. It takes about half as long again to be quite still. */
  readonly duration?: number;
  /** How far it goes past the target: 0 not at all, 0.2 a little, 1 for ever. */
  readonly bounce?: number;
}

/** The same as physics has it. Below a damping of 1 it passes the target. */
export interface SpringPhysics {
  readonly response?: number;
  readonly damping?: number;
}
export const physicsOf = ({ duration = 0.32, bounce = 0 }: SpringOptions = {}): Required<SpringPhysics> => ({ response: duration, damping: 1 - Math.max(0, Math.min(0.95, bounce)) });

export interface MoveOptions extends SpringOptions {
  /** Pixels per second, as a finger had them when it let go. Without it, the speed it has now. */
  readonly velocity?: number;
  /** When it has arrived. Not called when something else took it on the way. */
  readonly done?: () => void;
}
/** What a finger can take, hold and throw. */
export interface Moving {
  /** Where it is now, also on its way. */
  readonly value: number;
  readonly moving: boolean;
  set(value: number): void;
  stop(): void;
  to(target: number, options?: MoveOptions): void;
}

/** Position and speed of a spring after `t` seconds. Exact at any time, so a dropped frame changes nothing. */
export function springAt(t: number, distance: number, velocity: number, { response = 0.32, damping = 1 }: SpringPhysics = {}): { value: number; velocity: number } {
  const w = (2 * Math.PI) / response;
  if (damping >= 1) {
    const c = velocity + w * distance;
    const e = Math.exp(-w * t);
    return { value: (distance + c * t) * e, velocity: (c - w * (distance + c * t)) * e };
  }
  const d = w * Math.sqrt(1 - damping * damping);
  const s = damping * w;
  const b = (velocity + s * distance) / d;
  const e = Math.exp(-s * t);
  const [cos, sin] = [Math.cos(d * t), Math.sin(d * t)];
  return { value: e * (distance * cos + b * sin), velocity: e * ((b * d - s * distance) * cos - (distance * d + s * b) * sin) };
}

/** Nobody can see it move any more: a quarter of a pixel away and slower than eight pixels a second. */
const still = (at: { readonly value: number; readonly velocity: number }): boolean => Math.abs(at.value) < 0.25 && Math.abs(at.velocity) < 8;

/** Sixty places a second on the way to zero, the last of them zero itself. Never longer than three seconds. */
export function pathOf(distance: number, velocity: number, options?: SpringOptions): readonly number[] {
  const path: number[] = [];
  const physics = physicsOf(options);
  for (let i = 0; i < 180; i++) {
    const at = springAt(i / 60, distance, velocity, physics);
    if (i > 0 && still(at)) break;
    path.push(at.value);
  }
  return [...path, 0];
}

/**
 * The same spring for a CSS transition, as a curve with the time it needs: `transition-duration` and
 * `transition-timing-function`, or the values of a `dur` and an `ease` token.
 */
export function springEase(options: SpringOptions = {}): { readonly duration: `${number}ms`; readonly ease: `linear(${string})` } {
  // On a way of 500 pixels, about the longest there is on a screen.
  const path = pathOf(500, 0, options);
  const every = Math.max(1, Math.floor(path.length / 24));
  const points = path.flatMap((v, i) => (i === path.length - 1 ? ["1"] : i % every ? [] : [`${+(1 - v / 500).toFixed(3)} ${+((i / (path.length - 1)) * 100).toFixed(1)}%`]));
  return { duration: `${Math.round(((path.length - 1) / 60) * 1000)}ms`, ease: `linear(${points.join(", ")})` };
}

/**
 * One number that moves, for what only a script can write, such as how far something is scrolled.
 * What can be written as `transform` or `opacity` takes a `Glide` instead, which goes on while the page is busy.
 * A new target keeps the speed it has, and a finger can take it at any moment.
 */
export class Spring implements Moving {
  private frame = 0;
  private speed = 0;
  private last = 0;
  constructor(public value: number, private readonly draw: (value: number) => void) {}

  get moving(): boolean {
    return this.frame !== 0;
  }

  /** Puts it somewhere at once, as under a finger. */
  set(value: number): void {
    this.stop();
    this.value = value;
    this.draw(value);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  to(target: number, { velocity = this.moving ? this.speed : 0, done, ...options }: MoveOptions = {}): void {
    const since = this.moving ? this.last : 0;
    this.stop();
    if (reducedMotion()) {
      this.set(target);
      done?.();
      return;
    }
    const from = this.value - target;
    const physics = physicsOf(options);
    let start = 0;
    const step = (now: number) => {
      // On from the last frame, or from one frame ago, so that a release never stalls.
      start ||= since || now - 16;
      this.last = now;
      const at = springAt((now - start) / 1000, from, velocity, physics);
      this.speed = at.velocity;
      if (still(at)) {
        this.frame = 0;
        this.speed = 0;
        this.value = target;
        this.draw(target);
        done?.();
        return;
      }
      this.value = target + at.value;
      this.draw(this.value);
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}

/** Beyond the end, the further you pull the less it follows. */
export const rubberBand = (over: number, size: number): number => Math.sign(over) * (1 - 1 / ((Math.abs(over) * 0.55) / size + 1)) * size;

/** Speed of a finger, in pixels per second, from its last tenth of a second. */
export class Speed {
  private points: { t: number; v: number }[] = [];
  add(v: number, t = performance.now()): void {
    this.points.push({ t, v });
    while (this.points.length > 2 && t - this.points[0]!.t > 100) this.points.shift();
  }
  get(now = performance.now()): number {
    const [first, last] = [this.points[0], this.points.at(-1)];
    // Held still before letting go: no speed.
    if (!first || !last || last.t === first.t || now - last.t > 80) return 0;
    return ((last.v - first.v) / (last.t - first.t)) * 1000;
  }
}
