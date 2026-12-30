import { expect, test } from "bun:test";
import { begin, next } from "../../packages/cordwain/src/kit-native/sheet-hand";

const start = (height = 300, scroll = 0, limit = 400) => begin([300, 600], height, scroll, limit);
const move = (state: ReturnType<typeof begin>, dy: number) => next(state, { type: "move", dy });
const end = (state: ReturnType<typeof begin>, velocity: number) => next(state, { type: "release", velocity });

test("one track expands before scrolling and reverses at the top", () => {
  let s = start();
  for (const [dy, height, scroll] of [[-60,360,0],[-250,550,0],[-340,600,40],[-380,600,80],[-315,600,15],[-295,595,0],[0,300,0]] as const) {
    s = move(s, dy);
    expect([s.height, s.scroll]).toEqual([height, scroll]);
  }
});
test("a pull starting inside a list scrolls down to zero first", () => {
  const s = start(600, 80);
  expect(move(s, 70)).toMatchObject({ height: 600, scroll: 10 });
  expect(move(s, 100)).toMatchObject({ height: 580, scroll: 0 });
  expect(end(move(s, 50), 5000).height).toBe(600);
});
test("slow, fast and thrown closed from the same position", () => {
  const s = move(start(), -80);
  expect(end(s, -50).height).toBe(300);
  expect(end(s, -900).height).toBe(600);
  expect(end(s, 2400).height).toBe(0);
});
test("a second finger or interruption settles without dismissing or accepting later moves", () => {
  for (const type of ["second", "cancel"] as const) {
    const s = next(move(start(), 240), { type });
    expect(s.height).toBe(300);
    expect(move(s, 200)).toBe(s);
    expect(end(s, 8000)).toBe(s);
  }
});
test("an interrupted spring starts at its sampled height and resists at both ends", () => {
  const s = start(472, 0, 0);
  expect(move(s, 0).height).toBe(472);
  expect(move(s, -200).height).toBeGreaterThan(600);
  expect(move(s, -200).height).toBeLessThan(672);
  expect(move(s, 572).height).toBeGreaterThan(-100);
  expect(move(s, 572).height).toBeLessThan(0);
});
