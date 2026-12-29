/**
 * Moves the phone kit with Reanimated, so that sizes too are animated on the UI thread:
 * `import "cordwain/native/reanimated"` once, in an app that has `react-native-reanimated`. Without it nothing changes.
 */
import { createElement, useEffect, type ComponentType, type ReactNode } from "react";
import { useEnv, DEP_REDUCED } from "./env";
import { registerMotionDriver, springFromDurationBounce, type MotionDriverProps } from "./motion";

declare const require: (id: string) => unknown;

interface Shared { value: number }
export interface ReanimatedLike {
  readonly default: { readonly View: ComponentType<Record<string, unknown>> };
  useSharedValue(initial: number): Shared;
  useAnimatedStyle(make: () => object): object;
  withSpring(to: number, config: { readonly stiffness: number; readonly damping: number; readonly mass: number }): number;
}
const isReanimated = (value: unknown): value is ReanimatedLike => typeof value === "object" && value !== null && "useSharedValue" in value && "withSpring" in value;

function lookUp(): ReanimatedLike | null {
  try {
    const found = require("react-native-reanimated");
    return isReanimated(found) ? found : null;
  } catch {
    return null;
  }
}

function driverOf(reanimated: ReanimatedLike) {
  const { stiffness, damping, mass } = springFromDurationBounce(0.42, 0.18);
  const spring = { stiffness, damping, mass };
  return function Reanimating({ to, instant, style, children, ...rest }: MotionDriverProps): ReactNode {
    const still = useEnv(DEP_REDUCED).reducedMotion || instant === true;
    const x = reanimated.useSharedValue(to.x ?? 0);
    const y = reanimated.useSharedValue(to.y ?? 0);
    const scale = reanimated.useSharedValue(to.scale ?? 1);
    const opacity = reanimated.useSharedValue(to.opacity ?? 1);
    const width = reanimated.useSharedValue(to.width ?? 0);
    useEffect(() => {
      const go = (shared: Shared, target: number | undefined) => {
        if (target !== undefined) shared.value = still ? target : reanimated.withSpring(target, spring);
      };
      go(x, to.x);
      go(y, to.y);
      go(scale, to.scale);
      go(opacity, to.opacity);
      go(width, to.width);
    }, [still, to.x, to.y, to.scale, to.opacity, to.width, x, y, scale, opacity, width]);
    const hasX = to.x !== undefined;
    const hasY = to.y !== undefined;
    const hasScale = to.scale !== undefined;
    const hasOpacity = to.opacity !== undefined;
    const hasWidth = to.width !== undefined;
    const moving = reanimated.useAnimatedStyle(() => {
      "worklet";
      const out: { transform?: object[]; opacity?: number; width?: number } = {};
      const transform: object[] = [];
      if (hasX) transform.push({ translateX: x.value });
      if (hasY) transform.push({ translateY: y.value });
      if (hasScale) transform.push({ scale: scale.value });
      if (transform.length) out.transform = transform;
      if (hasOpacity) out.opacity = opacity.value;
      if (hasWidth) out.width = width.value;
      return out;
    });
    return createElement(reanimated.default.View, { ...rest, style: [style, moving] }, children);
  };
}

/** True when Reanimated was found and now moves the kit. */
export function registerReanimated(reanimated: ReanimatedLike | null = lookUp()): boolean {
  if (!reanimated) return false;
  registerMotionDriver(driverOf(reanimated));
  return true;
}

registerReanimated();
