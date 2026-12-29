import { reducedMotion } from "./dom";

export interface SpringOptions {
  /** Seconds to get there, roughly. */
  readonly response?: number;
  /** 1 never passes the target. Below 1 it does, a little. */
  readonly damping?: number;
}

/** Position and speed of a spring after `t` seconds. Exact at any time, so a dropped frame changes nothing. */
export function springAt(t: number, distance: number, velocity: number, { response = 0.32, damping = 1 }: SpringOptions = {}): { value: number; velocity: number } {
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

/** One number that moves. A new target keeps the speed it has, and a finger can take it at any moment. */
export class Spring {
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

  to(target: number, { velocity = this.moving ? this.speed : 0, done, ...options }: SpringOptions & { readonly velocity?: number; readonly done?: () => void } = {}): void {
    const since = this.moving ? this.last : 0;
    this.stop();
    if (reducedMotion()) {
      this.set(target);
      done?.();
      return;
    }
    const from = this.value - target;
    let start = 0;
    const step = (now: number) => {
      // On from the last frame, or from one frame ago, so that a release never stalls.
      start ||= since || now - 16;
      this.last = now;
      const at = springAt((now - start) / 1000, from, velocity, options);
      this.speed = at.velocity;
      if (Math.abs(at.value) < 0.25 && Math.abs(at.velocity) < 8) {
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
