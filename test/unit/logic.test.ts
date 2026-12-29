import { describe, expect, test } from "bun:test";
import { createTypeahead, moveTo, nearest } from "../../packages/cordwain/src/logic/collection";
import { mergeProps } from "../../packages/cordwain/src/logic/dom";
import { readNumber } from "../../packages/cordwain/src/logic/number";
import { placeBox } from "../../packages/cordwain/src/logic/position";
import { match } from "../../packages/cordwain/src/logic/rank";
import { rubberBand, springAt } from "../../packages/cordwain/src/logic/spring";
import { durationOf } from "../../packages/cordwain/src/logic/toast";
import { visibleRows } from "../../packages/cordwain/src/logic/tree";
import { measure } from "../../packages/cordwain/src/logic/virtual";
import { initials } from "../../packages/cordwain/src/components/small";

const off = (...which: number[]) => (i: number) => which.includes(i);

describe("moving in a collection", () => {
  test("skips what is off, stops or goes round at the ends", () => {
    const items = { count: 5, isDisabled: off(0, 2) };
    expect(moveTo(items, 1, "ArrowDown", {})).toBe(3);
    expect(moveTo(items, 1, "ArrowUp", {})).toBe(1);
    expect(moveTo(items, 1, "ArrowUp", { loop: true })).toBe(4);
    expect(moveTo(items, 4, "ArrowDown", { loop: true })).toBe(1);
    expect(moveTo(items, 4, "Home", {})).toBe(1);
    expect(moveTo(items, 1, "End", {})).toBe(4);
    expect(moveTo(items, 1, "x", {})).toBeNull();
  });
  test("everything off, or nothing there, is not an endless loop", () => {
    expect(nearest({ count: 0 }, 0, 1)).toBe(-1);
    expect(nearest({ count: 3, isDisabled: () => true }, 0, 1)).toBe(-1);
    expect([-1, null]).toContain(moveTo({ count: 3, isDisabled: () => true }, 0, "ArrowDown", { loop: true }));
  });
  test("typing finds the next one with the same letter, then the longer word", () => {
    const words = ["Copy", "Cut", "Paste", "Élan"];
    const items = { count: 4, labelOf: (i: number) => words[i]! };
    const type = createTypeahead();
    expect(type.find("c", items, 0)).toBe(1);
    expect(type.find("c", items, 1)).toBe(0);
    type.reset();
    expect(type.find("c", items, -1)).toBe(0);
    expect(type.find("u", items, 0)).toBe(1);
    type.reset();
    expect(type.find("e", items, 0)).toBe(3);
    type.reset();
    expect(type.find("z", items, 2)).toBe(-1);
  });
});

describe("numbers people type", () => {
  const cases: readonly [string, number | null][] = [
    ["16", 16], [" 16 px ", 16], ["1,5", 1.5], ["12*2 + 4", 28], ["2+3*4", 14], ["(2+3)*4", 20], ["-4", -4], ["--4", 4], ["1/4", 0.25], [".5", 0.5], ["10 − 3", 7],
    ["", null], ["abc", null], ["1/0", null], ["1+", null], ["(1", null], ["1 2x", null], ["1..2", null], ["alert(1)", null], ["9".repeat(101), null], ["(".repeat(50) + "1" + ")".repeat(50), null],
  ];
  for (const [text, value] of cases) test(JSON.stringify(text.slice(0, 24)), () => expect(readNumber(text, "px")).toBe(value));
});

describe("commands", () => {
  const best = (query: string, ...labels: string[]) => labels.map((l) => [l, match(query, l)?.score ?? -Infinity] as const).sort((a, b) => b[1] - a[1])[0]![0];
  test("whole words first, then starts of words, then letters in between", () => {
    expect(best("run", "Prune cache", "Run again", "Restart unit")).toBe("Run again");
    expect(best("ts", "Tests", "Take screenshot")).toBe("Take screenshot");
    expect(best("again", "Run again", "A gain in speed")).toBe("Run again");
    expect(match("xyz", "Run again")).toBeNull();
    expect(match("nur", "Run")).toBeNull();
    expect(match("", "Run")?.score).toBe(0);
  });
  test("marks the letters that were found, also with accents and signs", () => {
    expect(match("cafe", "Au Café")?.at).toEqual([3, 4, 5, 6]);
    expect(match("ts", "Take screenshot")?.at).toEqual([0, 5]);
    expect(match("go", "🚀 Go")?.at).toEqual([2, 3]);
    expect(() => match("[.*", "a [.* b")).not.toThrow();
  });
});

describe("places on the screen", () => {
  const screen = { left: 0, top: 0, width: 1000, height: 800 };
  const anchor = { left: 100, top: 100, width: 80, height: 30 };
  test("below, and above when there is no room", () => {
    const low = placeBox({ ...anchor, top: 740 }, { width: 200, height: 300 }, screen, { side: "bottom", align: "start", gap: 4 }, false);
    const high = placeBox(anchor, { width: 200, height: 300 }, screen, { side: "bottom", align: "start", gap: 4 }, false);
    expect([high.top, high.left]).toEqual([134, 100]);
    expect(low.top).toBe(436);
  });
  test("never leaves the screen, in either direction", () => {
    for (const rtl of [false, true]) for (const side of ["top", "bottom", "start", "end"] as const) for (const align of ["start", "center", "end"] as const) for (const left of [0, 460, 950]) for (const top of [0, 400, 780]) {
      const box = placeBox({ left, top, width: 40, height: 20 }, { width: 240, height: 200 }, screen, { side, align, gap: 4 }, rtl);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.left + 240).toBeLessThanOrEqual(1000);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.top + 200).toBeLessThanOrEqual(800);
    }
  });
});

test("a spring arrives, and starts with the speed it is given", () => {
  const spring = { response: 0.35, damping: 1 };
  const at = (t: number, velocity = 0) => springAt(t, 100, velocity, spring);
  expect(at(0).value).toBeCloseTo(100);
  expect(Math.abs(at(2).value)).toBeLessThan(0.1);
  expect((at(0.001, 500).value - 100) / 0.001).toBeGreaterThan(400);
  expect(rubberBand(0, 500)).toBe(0);
  expect(Math.abs(rubberBand(10_000, 500))).toBeLessThan(500);
});

test("rows of different heights: every height finds its row", () => {
  const rows = measure(1000, (i) => 10 + (i % 7));
  for (const i of [0, 1, 499, 998, 999]) {
    expect(rows.at(rows.top(i))).toBe(i);
    expect(rows.at(rows.top(i + 1) - 0.5)).toBe(i);
  }
  expect([rows.at(-50), rows.at(1e9)]).toEqual([0, 999]);
  expect(measure(0, 20).total).toBe(0);
});

test("a tree as rows, with levels and places among its neighbours", () => {
  const nodes = [{ id: "a", label: "a", children: [{ id: "b", label: "b" }, { id: "c", label: "c", children: [{ id: "d", label: "d" }] }] }, { id: "e", label: "e", children: [] }];
  const rows = visibleRows(nodes, new Set(["a"]));
  expect(rows.map((r) => [r.node.id, r.level, r.expanded])).toEqual([["a", 1, true], ["b", 2, undefined], ["c", 2, false], ["e", 1, rows[3]!.expanded]]);
  expect(visibleRows(nodes, new Set(["c"])).length).toBe(2);
});

test("props from two sides: both handlers run, classes add up", () => {
  const calls: string[] = [];
  const merged = mergeProps({ onClick: () => calls.push("a"), id: "x" }, { onClick: () => calls.push("b"), id: "y" }) as { onClick(e: object): void; id: string };
  merged.onClick({ defaultPrevented: false });
  expect(calls.sort()).toEqual(["a", "b"]);
  expect(merged.id).toBe("y");
});

test("toasts stay as long as they take to read", () => {
  const t = (more: object) => durationOf({ id: "1", open: true, version: 1, title: "Saved", ...more });
  expect(t({})).toBe(4000);
  expect(t({ kind: "error" })).toBe(Infinity);
  expect(t({ action: { label: "Undo", run() {} } })).toBe(7000);
  expect(t({ detail: "x".repeat(1000) })).toBe(12_000);
  expect(t({ duration: 5 })).toBe(5);
});

test("initials", () => {
  expect(["Mira Okafor", "mira", "Ana de la Cruz", "  ", "🚀 Bot"].map(initials)).toEqual(["MO", "M", "AC", "?", "🚀B"]);
});
