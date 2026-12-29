import { expect, test } from "bun:test";
import { arrange, nextSort, textOf, type TableColumn } from "./table";

interface R { n: string; v: number | null }
const rows: R[] = [{ n: "Item 10", v: 2 }, { n: "item 9", v: null }, { n: "Élan", v: 2 }, { n: "", v: 1 }];
const columns: TableColumn<R>[] = [{ id: "n", header: "N", value: (r) => r.n }, { id: "v", header: "V", value: (r) => r.v }];
const by = (...a: Parameters<typeof arrange<R>>) => arrange(...a).map((r) => r.n);

test("sorts words as people do and puts nothing last, whichever way", () => {
  expect(by(rows, columns, [{ id: "n", down: false }])).toEqual(["Élan", "item 9", "Item 10", ""]);
  expect(by(rows, columns, [{ id: "n", down: true }])).toEqual(["Item 10", "item 9", "Élan", ""]);
  expect(by(rows, columns, [{ id: "v", down: true }])).toEqual(["Item 10", "Élan", "", "item 9"]);
});
test("equal ones keep their order, and a second sort decides between them", () => {
  expect(by(rows, columns, [{ id: "v", down: false }])).toEqual(["", "Item 10", "Élan", "item 9"]);
  expect(by(rows, columns, [{ id: "v", down: false }, { id: "n", down: false }])).toEqual(["", "Élan", "Item 10", "item 9"]);
});
test("finds without accents, in any column, and gives back the same list when there is nothing to do", () => {
  expect(by(rows, columns, [], {}, "elan 2")).toEqual(["Élan"]);
  expect(by(rows, columns, [], { n: "ITEM" })).toEqual(["Item 10", "item 9"]);
  expect(by(rows, columns, [], { v: ["1"] })).toEqual([""]);
  expect(arrange(rows, columns, [], { v: [], gone: "x" }, "  ")).toBe(rows);
});
test("wrong columns and dates do no harm", () => {
  expect(arrange(rows, columns, [{ id: "gone", down: true }])).toBe(rows);
  expect(textOf(new Date(NaN))).toBe("");
  expect(textOf(undefined)).toBe("");
});
test("a press goes up, down and back", () => {
  const up = nextSort([], "n", false);
  expect(up).toEqual([{ id: "n", down: false }]);
  expect(nextSort(up, "n", false)).toEqual([{ id: "n", down: true }]);
  expect(nextSort([{ id: "n", down: true }], "n", false)).toEqual([]);
  expect(nextSort(up, "v", true)).toEqual([{ id: "n", down: false }, { id: "v", down: false }]);
  expect(nextSort([{ id: "n", down: true }, { id: "v", down: false }], "n", true)).toEqual([{ id: "v", down: false }]);
});
