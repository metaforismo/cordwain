import { describe, expect, test } from "bun:test";
import { pathOf, springAt, springEase } from "./spring";

describe("a spring is said with a duration and a bounce", () => {
  test("no bounce never passes the target, a bounce does, a little", () => {
    expect(Math.min(...pathOf(400, 0, { duration: 0.4 }))).toBeGreaterThanOrEqual(0);
    const low = Math.min(...pathOf(400, 0, { duration: 0.4, bounce: 0.2 }));
    expect(low).toBeLessThan(-2);
    expect(low).toBeGreaterThan(-20);
  });
  test("the way ends exactly at the target and keeps to three seconds, whatever it is given", () => {
    for (const options of [{}, { duration: 0.1 }, { duration: 100 }, { bounce: 1 }, { bounce: 50, duration: 2 }]) for (const [distance, velocity] of [[0, 0], [800, 0], [-800, 9000], [0.1, -1]] as const) {
      const path = pathOf(distance, velocity, options);
      expect(path.length).toBeLessThanOrEqual(181);
      expect(path.at(-1)).toBe(0);
      expect(path[0]).toBe(path.length > 1 ? distance : 0);
      expect(path.every(Number.isFinite)).toBe(true);
    }
  });
  test("a throw goes on in its direction before it comes back", () => {
    // At 1/w - x/(v + wx) = 31 ms, where the speed of a critically damped spring is zero: 138 pixels.
    expect(Math.max(...pathOf(100, 3000))).toBeCloseTo(138, 0);
    expect(springAt(0, 100, 3000).velocity).toBeCloseTo(3000);
  });
  test("as a curve for CSS it starts at 0, ends at 1, and says how long it takes", () => {
    const { duration, ease } = springEase({ duration: 0.3, bounce: 0.2 });
    const points = ease.slice(7, -1).split(", ");
    expect(points[0]).toBe("0 0%");
    expect(points.at(-1)).toBe("1");
    expect(points.length).toBeLessThan(60);
    expect(points.some((p) => Number(p.split(" ")[0]) > 1)).toBe(true);
    expect(Number.parseInt(duration)).toBeGreaterThan(300);
    expect(Number.parseInt(duration)).toBeLessThan(900);
    const shares = points.slice(0, -1).map((p) => Number.parseFloat(p.split(" ")[1]!));
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
  });
});
