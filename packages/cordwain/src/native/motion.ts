/**
 * Motion on phones:
 * - Same `transition` values as web (`duration`, `ease`, `delay`, tokens, or `{ duration, bounce }`).
 * - React Native `Animated` with automatic `useNativeDriver: true` for compositor properties.
 * - Springs parameterized by `(duration, bounce)` matching `logic/spring.ts`.
 * - Mid-flight interruption preserves exact velocity.
 * - `<Presence>` keeps exiting children mounted until exit finishes; reduced motion is automatic.
 */
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { springAt } from "../logic/spring";
import { defaultConfig, type Config } from "../style/config";
import { DEP_REDUCED, getNativeEnv, useEnv } from "./env";

export const NATIVE_DRIVER_PROPERTIES: ReadonlySet<string> = new Set([
  "opacity",
  "transform",
  "translateX",
  "translateY",
  "scale",
  "scaleX",
  "scaleY",
  "rotate",
  "rotateX",
  "rotateY",
  "rotateZ",
  "skewX",
  "skewY",
  "perspective",
]);

export function canUseNativeDriver(property: string): boolean {
  return NATIVE_DRIVER_PROPERTIES.has(property);
}

export interface SpringPhysics {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  /** Perceptual response duration in seconds (for `springAt`). */
  readonly response: number;
  /** Damping ratio zeta (`1` = critical, `< 1` = bouncy, `> 1` = overdamped). */
  readonly dampingRatio: number;
}

/**
 * Converts perceptual `(durationSeconds, bounce)` into React Native `Animated.spring`
 * stiffness/damping/mass parameters (mass = 1, damped harmonic oscillator).
 * - `bounce = 0` -> critically damped (`dampingRatio = 1`, zero overshoot).
 * - `bounce in (0, 1)` -> underdamped (`dampingRatio = 1 - bounce`).
 * - `bounce in (-1, 0)` -> overdamped (`dampingRatio = 1 / (1 + bounce)`).
 */
export function springFromDurationBounce(durationSeconds = 0.35, bounce = 0): SpringPhysics {
  const response = Math.max(0.01, Math.min(10, Number.isFinite(durationSeconds) ? durationSeconds : 0.35));
  const clampedBounce = Math.max(-0.95, Math.min(0.95, Number.isFinite(bounce) ? bounce : 0));
  const dampingRatio = clampedBounce >= 0 ? 1 - clampedBounce : 1 / (1 + clampedBounce);
  const w0 = (2 * Math.PI) / response;
  const stiffness = w0 * w0;
  const damping = 2 * dampingRatio * w0;
  return { stiffness, damping, mass: 1, response, dampingRatio };
}

export interface TransitionConfig {
  readonly properties: readonly string[];
  readonly kind: "spring" | "timing";
  readonly durationMs: number;
  readonly bounce: number;
  readonly delayMs: number;
  readonly easing?: string;
}

export type TransitionInput =
  | string
  | {
      readonly transition?: string;
      readonly duration?: number | string;
      readonly bounce?: number;
      readonly ease?: string;
      readonly delay?: number | string;
    };

function parseMs(val: number | string | undefined, config: Config, fallback: number): number {
  if (val === undefined) return fallback;
  if (typeof val === "number") {
    // Values <= 10 in spring `{ duration: 0.35 }` are seconds; larger values are ms.
    return Number.isFinite(val) ? Math.max(0, val <= 10 && val > 0 ? val * 1000 : val) : fallback;
  }
  const t = val.trim();
  const tok = config.dur[t];
  const src = (Array.isArray(tok) ? tok[0] : tok) ?? t;
  if (src.endsWith("ms")) {
    const n = Number(src.slice(0, -2));
    return Number.isFinite(n) ? Math.max(0, n) : fallback;
  }
  if (src.endsWith("s")) {
    const n = Number(src.slice(0, -1));
    return Number.isFinite(n) ? Math.max(0, n * 1000) : fallback;
  }
  const n = Number(src);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

/** Parses web-identical Cordwain `transition` / `duration` / `ease` / `delay` into a native `TransitionConfig`. */
export function parseTransition(input: TransitionInput | undefined, config: Config = defaultConfig): TransitionConfig {
  if (!input) {
    return { properties: ["opacity", "transform"], kind: "spring", durationMs: 320, bounce: 0, delayMs: 0 };
  }
  if (typeof input === "string") {
    const t = input.trim();
    if (t === "spring") {
      return { properties: ["opacity", "transform"], kind: "spring", durationMs: 420, bounce: 0.18, delayMs: 0 };
    }
    if (t in config.dur) {
      return {
        properties: ["opacity", "transform"],
        kind: t === "spring" ? "spring" : "timing",
        durationMs: parseMs(t, config, 200),
        bounce: t === "spring" ? 0.18 : 0,
        delayMs: 0,
      };
    }
    const props = t
      .split(",")
      .map((p) => p.trim().split(/\s+/)[0]!)
      .filter(Boolean);
    const hasSpring = t.includes("spring") || t.includes("linear(");
    const durMatch = /(\d+(?:\.\d+)?)(ms|s)\b/.exec(t);
    const durationMs = durMatch ? parseMs(durMatch[0], config, 200) : 200;
    return {
      properties: props.length ? props : ["opacity", "transform"],
      kind: hasSpring ? "spring" : "timing",
      durationMs,
      bounce: hasSpring ? 0.18 : 0,
      delayMs: 0,
    };
  }

  const rawEase = input.ease?.trim();
  const easeTok = rawEase ? config.ease[rawEase] : undefined;
  const resolvedEase: string | undefined =
    easeTok === undefined ? rawEase : typeof easeTok === "string" ? easeTok : easeTok[0];
  const isSpring =
    input.bounce !== undefined ||
    rawEase === "spring" ||
    Boolean(resolvedEase && resolvedEase.includes("linear("));
  const durationMs =
    input.duration !== undefined
      ? parseMs(input.duration, config, isSpring ? 420 : 200)
      : isSpring
        ? 420
        : 200;
  const delayMs = parseMs(input.delay, config, 0);
  const properties = input.transition
    ? input.transition
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
    : ["opacity", "transform"];

  return {
    properties: properties.length ? properties : ["opacity", "transform"],
    kind: isSpring ? "spring" : "timing",
    durationMs,
    bounce: input.bounce ?? (isSpring ? 0.18 : 0),
    delayMs,
    ...(resolvedEase ? { easing: resolvedEase } : {}),
  };
}

export interface AnimatedValueLike {
  setValue(value: number): void;
  stopAnimation(callback?: (value: number) => void): void;
  __getValue?(): number;
}

export interface CompositeAnimationLike {
  start(callback?: (result: { readonly finished: boolean }) => void): void;
  stop(): void;
}

export interface AnimatedSpringConfig {
  readonly toValue: number;
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly velocity: number;
  readonly useNativeDriver: boolean;
  readonly delay?: number;
}

export interface AnimatedTimingConfig {
  readonly toValue: number;
  readonly duration: number;
  readonly delay?: number;
  readonly useNativeDriver: boolean;
}

export interface AnimatedModuleLike {
  readonly Value: new (initial: number) => AnimatedValueLike;
  spring(value: AnimatedValueLike, config: AnimatedSpringConfig): CompositeAnimationLike;
  timing(value: AnimatedValueLike, config: AnimatedTimingConfig): CompositeAnimationLike;
}

export interface RecordedAnimationCall {
  readonly kind: "spring" | "timing";
  readonly config: AnimatedSpringConfig | AnimatedTimingConfig;
}

/** Lightweight deterministic `Animated` implementation used when React Native is not mounted (e.g. unit tests). */
export function createFallbackAnimated(log?: RecordedAnimationCall[]): AnimatedModuleLike {
  class FallbackValue implements AnimatedValueLike {
    private val: number;
    constructor(initial: number) {
      this.val = initial;
    }
    setValue(v: number): void {
      this.val = v;
    }
    stopAnimation(cb?: (v: number) => void): void {
      cb?.(this.val);
    }
    __getValue(): number {
      return this.val;
    }
  }

  return {
    Value: FallbackValue,
    spring(value, config) {
      log?.push({ kind: "spring", config });
      let stopped = false;
      return {
        start(cb) {
          if (stopped) return;
          value.setValue(config.toValue);
          cb?.({ finished: true });
        },
        stop() {
          stopped = true;
        },
      };
    },
    timing(value, config) {
      log?.push({ kind: "timing", config });
      let stopped = false;
      return {
        start(cb) {
          if (stopped) return;
          value.setValue(config.toValue);
          cb?.({ finished: true });
        },
        stop() {
          stopped = true;
        },
      };
    },
  };
}

let activeAnimated: AnimatedModuleLike = createFallbackAnimated();

/** Connects React Native's `Animated` module so all springs and transitions run with RN's native driver. */
export function registerAnimated(animated: AnimatedModuleLike): void {
  activeAnimated = animated;
}

export function getAnimated(): AnimatedModuleLike {
  return activeAnimated;
}

/**
 * Interruptible native-driver spring/transition value.
 * Tracks analytical position and velocity via `springAt`, so interrupting mid-flight
 * preserves exact speed into the new `Animated.spring(..., { velocity, useNativeDriver })` call.
 */
export class InterruptibleMotionValue {
  readonly animated: AnimatedValueLike;
  private current: number;
  private target: number;
  private startValue: number;
  private startVelocity = 0;
  private startTimeMs = 0;
  private activePhysics: SpringPhysics | null = null;
  private activeAnim: CompositeAnimationLike | null = null;
  private moving = false;
  readonly property: string;
  private readonly animatedImpl?: AnimatedModuleLike;
  private readonly now: () => number;

  constructor(
    initial: number,
    options: { readonly property?: string; readonly animated?: AnimatedModuleLike; readonly now?: () => number } = {},
  ) {
    this.animatedImpl = options.animated;
    const impl = options.animated ?? activeAnimated;
    this.animated = new impl.Value(initial);
    this.current = initial;
    this.target = initial;
    this.startValue = initial;
    this.property = options.property ?? "opacity";
    this.now = options.now ?? (() => Date.now());
  }

  /** Samples exact analytical `(value, velocity)` at time `nowMs`. */
  sample(nowMs = this.now()): { readonly value: number; readonly velocity: number } {
    if (!this.moving || !this.activePhysics) {
      return { value: this.current, velocity: 0 };
    }
    const elapsedSec = Math.max(0, (nowMs - this.startTimeMs) / 1000);
    const dist = this.startValue - this.target;
    const at = springAt(elapsedSec, dist, this.startVelocity, {
      response: this.activePhysics.response,
      damping: this.activePhysics.dampingRatio,
    });
    return {
      value: this.target + at.value,
      velocity: at.velocity,
    };
  }

  /** Immediately sets value (e.g. under a finger gesture or reduced motion). */
  set(value: number): void {
    this.activeAnim?.stop();
    this.activeAnim = null;
    this.moving = false;
    this.activePhysics = null;
    this.current = value;
    this.target = value;
    this.startValue = value;
    this.startVelocity = 0;
    this.animated.setValue(value);
  }

  /**
   * Animates toward `nextTarget` using the native driver when supported.
   * If already in flight, samples current `(value, velocity)` and feeds exact velocity
   * into the new `Animated.spring` so direction reversals never snap or stall.
   */
  to(
    nextTarget: number,
    options: {
      readonly transition?: TransitionInput;
      readonly velocity?: number;
      readonly reducedMotion?: boolean;
      readonly animated?: AnimatedModuleLike;
      readonly onComplete?: (finished: boolean) => void;
    } = {},
  ): { readonly velocity: number; readonly useNativeDriver: boolean } {
    const env = getNativeEnv();
    const reduced = options.reducedMotion ?? env.reducedMotion;
    const useNativeDriver = canUseNativeDriver(this.property);
    const impl = options.animated ?? this.animatedImpl ?? activeAnimated;

    if (reduced) {
      this.set(nextTarget);
      options.onComplete?.(true);
      return { velocity: 0, useNativeDriver };
    }

    const nowMs = this.now();
    const sampled = this.sample(nowMs);
    const carryVelocity = options.velocity !== undefined ? options.velocity : sampled.velocity;
    const fromValue = this.moving ? sampled.value : this.current;

    this.activeAnim?.stop();
    this.animated.setValue(fromValue);

    const parsed = parseTransition(options.transition, env.config);
    if (parsed.kind === "spring" || Math.abs(carryVelocity) > 0.01) {
      const physics = springFromDurationBounce(parsed.durationMs / 1000, parsed.bounce);
      this.startValue = fromValue;
      this.target = nextTarget;
      this.startVelocity = carryVelocity;
      this.startTimeMs = nowMs;
      this.activePhysics = physics;
      this.moving = true;

      const anim = impl.spring(this.animated, {
        toValue: nextTarget,
        stiffness: physics.stiffness,
        damping: physics.damping,
        mass: physics.mass,
        velocity: carryVelocity,
        useNativeDriver,
        ...(parsed.delayMs > 0 ? { delay: parsed.delayMs } : {}),
      });
      this.activeAnim = anim;
      anim.start(({ finished }) => {
        if (this.activeAnim === anim) {
          this.activeAnim = null;
          this.moving = false;
          this.current = finished ? nextTarget : this.sample().value;
          if (finished) this.startVelocity = 0;
        }
        options.onComplete?.(finished);
      });
      return { velocity: carryVelocity, useNativeDriver };
    }

    this.startValue = fromValue;
    this.target = nextTarget;
    this.startVelocity = 0;
    this.startTimeMs = nowMs;
    this.activePhysics = null;
    this.moving = true;
    const anim = impl.timing(this.animated, {
      toValue: nextTarget,
      duration: parsed.durationMs,
      ...(parsed.delayMs > 0 ? { delay: parsed.delayMs } : {}),
      useNativeDriver,
    });
    this.activeAnim = anim;
    anim.start(({ finished }) => {
      if (this.activeAnim === anim) {
        this.activeAnim = null;
        this.moving = false;
        this.current = finished ? nextTarget : fromValue;
      }
      options.onComplete?.(finished);
    });
    return { velocity: 0, useNativeDriver };
  }
}

/** React hook owning one interruptible native-driver motion value that responds to `target` changes. */
export function useTransitionValue(
  target: number,
  options: { readonly property?: string; readonly transition?: TransitionInput } = {},
): AnimatedValueLike {
  const env = useEnv(DEP_REDUCED);
  const ctrlRef = useRef<InterruptibleMotionValue | null>(null);
  if (!ctrlRef.current) {
    ctrlRef.current = new InterruptibleMotionValue(target, { property: options.property });
  }
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    ctrlRef.current?.to(target, { transition: options.transition, reducedMotion: env.reducedMotion });
  }, [target, options.transition, env.reducedMotion]);
  return ctrlRef.current.animated;
}

export interface PresenceContextValue {
  readonly isPresent: boolean;
  readonly safeToRemove: () => void;
}

const PresenceContext = createContext<PresenceContextValue>({
  isPresent: true,
  safeToRemove: () => undefined,
});

/** Reads presence state inside `<Presence>` and signals when an exit animation completes. */
export function usePresence(): PresenceContextValue {
  return useContext(PresenceContext);
}

export interface PresenceProps {
  readonly present: boolean;
  /** Maximum exit wait in milliseconds when no child manually calls `safeToRemove()`. Defaults to `240`. */
  readonly exitDuration?: number;
  readonly onExitComplete?: () => void;
  readonly children?: ReactNode;
}

/**
 * Keeps exiting children mounted until their exit animation finishes.
 * Re-entering before exit completes cancels unmount cleanly.
 * Respects `reducedMotion` automatically (unmounts immediately when reduced motion is enabled).
 */
export function Presence({ present, exitDuration = 240, onExitComplete, children }: PresenceProps): ReactNode {
  const env = useEnv(DEP_REDUCED);
  const [mounted, setMounted] = useState(present);
  const [cachedChildren, setCachedChildren] = useState<ReactNode>(present ? children : null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (present && !mounted) {
    setMounted(true);
  }
  if (present && cachedChildren !== children) {
    setCachedChildren(children);
  }

  const safeToRemove = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setMounted(false);
    setCachedChildren(null);
    onExitComplete?.();
  }, [onExitComplete]);

  useEffect(() => {
    if (present) {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    if (!mounted) return;
    if (env.reducedMotion || exitDuration <= 0) {
      safeToRemove();
      return;
    }
    timerRef.current = setTimeout(safeToRemove, exitDuration);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [present, mounted, env.reducedMotion, exitDuration, safeToRemove]);

  const value = useMemo<PresenceContextValue>(
    () => ({ isPresent: present, safeToRemove }),
    [present, safeToRemove],
  );

  if (!mounted) return null;
  return createElement(PresenceContext.Provider, { value }, present ? children : cachedChildren);
}

/** What a motion driver is given: where to be, whether to be there at once, and what a view takes. */
export interface MotionDriverProps {
  readonly to: { readonly x?: number; readonly y?: number; readonly scale?: number; readonly opacity?: number; readonly width?: number };
  readonly instant?: boolean | undefined;
  readonly style?: unknown;
  readonly children?: ReactNode;
}
/** A component that moves what is in it to where `to` says, instead of React Native's `Animated`. */
export type MotionDriver = (props: MotionDriverProps) => ReactNode;

let driver: MotionDriver | null = null;

/** Replaces how the phone kit moves things, for example with Reanimated (`cordwain/native/reanimated`). `null` puts `Animated` back. */
export function registerMotionDriver(next: MotionDriver | null): void {
  driver = next;
}

export function getMotionDriver(): MotionDriver | null {
  return driver;
}
