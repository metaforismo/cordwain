import { reducedMotion } from "./dom";
import { pathOf, physicsOf, springAt, type MoveOptions, type Moving, type SpringPhysics } from "./spring";

/** What an element looks like at a value. Only `transform`, `translate`, `scale`, `rotate` and `opacity` stay off the main thread. */
export interface Track {
  readonly element: Element | null;
  readonly pseudo?: `::${string}`;
  readonly at: (value: number) => Keyframe;
}

/**
 * One number that the browser moves by itself. The whole way is given to it at the start, so it goes on at full
 * speed while the page is busy, and where it is at any moment is known from the clock: a finger can still take it.
 * At zero nothing is left on the elements.
 */
export class Glide implements Moving {
  private rest = 0;
  private way: { readonly target: number; readonly from: number; readonly velocity: number; readonly physics: SpringPhysics; readonly clock: Animation } | null = null;
  private held: Animation[] = [];
  constructor(private readonly tracks: () => readonly Track[]) {}

  get moving(): boolean {
    return this.way !== null;
  }
  get value(): number {
    return this.way ? this.way.target + this.now().value : this.rest;
  }
  private now(): { value: number; velocity: number } {
    if (!this.way) return { value: 0, velocity: 0 };
    const t = Number(this.way.clock.currentTime ?? 0) / 1000;
    return springAt(t, this.way.from, this.way.velocity, this.way.physics);
  }

  set(value: number): void {
    this.way = null;
    this.rest = value;
    this.show(value === 0 ? null : [value], { fill: "both" });
  }
  stop(): void {
    if (this.way) this.set(this.value);
  }
  /** Lets go of the elements, wherever they are. */
  clear(): void {
    this.set(0);
  }

  to(target: number, { velocity, done, ...options }: MoveOptions = {}): void {
    const caught = this.moving;
    const from = this.value - target;
    const speed = velocity ?? this.now().velocity;
    if (reducedMotion() || (from === 0 && speed === 0)) {
      this.set(target);
      done?.();
      return;
    }
    const path = pathOf(from, speed, options).map((v) => target + v);
    const [clock] = this.show(path, { duration: ((path.length - 1) / 60) * 1000, fill: "both" });
    // Nothing to move, as before the first drawing.
    if (!clock) {
      this.set(target);
      done?.();
      return;
    }
    // Out of a hand it goes on in this frame. From rest it waits for the first one, or a slow start would eat the way.
    if (caught || velocity) for (const a of this.held) a.startTime = document.timeline.currentTime;
    const way = { target, from, velocity: speed, physics: physicsOf(options), clock };
    this.way = way;
    clock.onfinish = () => {
      if (this.way !== way) return;
      this.set(target);
      done?.();
    };
  }

  /** New ones first, then the old ones go, so there is no moment without any. */
  private show(values: readonly number[] | null, timing: KeyframeAnimationOptions): readonly Animation[] {
    const old = this.held;
    this.held = [];
    if (values) for (const { element, pseudo, at } of this.tracks()) {
      if (!element) continue;
      const frames = values.map((v) => at(v));
      try {
        this.held.push(element.animate(frames.length > 1 ? frames : [frames[0]!, frames[0]!], { ...timing, ...(pseudo && { pseudoElement: pseudo }) }));
      } catch (error) {
        // A browser that cannot move this pseudo-element shows it as it is at rest. The element itself must still move.
        if (!pseudo) throw error;
      }
    }
    for (const a of old) {
      a.onfinish = null;
      a.cancel();
    }
    return this.held;
  }
}
