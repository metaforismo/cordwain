/** How the kit moves: springs of `native/motion.ts` on React Native's `Animated`, or whatever the host or the app has put in its place. */
import { useLayoutEffect, useState, type ReactNode } from "react";
import { getMotionDriver, InterruptibleMotionValue, type AnimatedValueLike } from "../native";
import { Animated, HostMoving } from "#platform";
import type { MovingProps } from "./host";

export const QUICK = { duration: 0.2, bounce: 0 };
export const SPRING = { duration: 0.42, bounce: 0.18 };

type Key = keyof MovingProps["to"];

function Animating({ to, instant, style, children, ...rest }: MovingProps): ReactNode {
  // A width cannot go to the native side, and one view is moved from one side only.
  const driven = to.width === undefined ? undefined : "width";
  const [values] = useState(() => {
    const made: Partial<Record<Key, InterruptibleMotionValue>> = {};
    for (const key of Object.keys(to) as Key[]) {
      made[key] = new InterruptibleMotionValue(to[key] ?? 0, { property: driven ?? (key === "x" ? "translateX" : key === "y" ? "translateY" : key) });
    }
    return made;
  });
  const { x, y, scale, opacity, width } = to;
  useLayoutEffect(() => {
    const next = { x, y, scale, opacity, width };
    for (const key of Object.keys(values) as Key[]) {
      const target = next[key];
      if (target === undefined) continue;
      if (instant) values[key]!.set(target);
      else values[key]!.to(target, { transition: SPRING });
    }
  }, [values, instant, x, y, scale, opacity, width]);
  // Taken off the screen in the middle of a move: the move stops.
  useLayoutEffect(() => () => {
    for (const value of Object.values(values)) value.set(0);
  }, [values]);
  const now = (key: Key): AnimatedValueLike | undefined => values[key]?.animated;
  const transform = [
    now("x") && { translateX: now("x") },
    now("y") && { translateY: now("y") },
    now("scale") && { scale: now("scale") },
  ].filter(Boolean);
  return (
    <Animated.View {...rest} style={[style, transform.length ? { transform } : null, now("opacity") ? { opacity: now("opacity") } : null, now("width") ? { width: now("width") } : null]}>
      {children}
    </Animated.View>
  );
}

/** A view that goes to where it should be. Under reduced motion it is there at once. */
export function Moving(props: MovingProps): ReactNode {
  const Driver = getMotionDriver() ?? HostMoving ?? Animating;
  return <Driver {...props} />;
}
