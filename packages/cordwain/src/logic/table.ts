import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { plain } from "./collection";
import { pageLocale } from "./date";
import { isRtl, useLatest } from "./dom";

export type CellValue = string | number | boolean | Date | null | undefined;

export interface TableColumn<T> {
  readonly id: string;
  readonly header: string;
  /** What is sorted and looked for, and what is shown when there is no `cell`. */
  readonly value: (row: T) => CellValue;
  /** Default true. */
  readonly sortable?: boolean;
  /** A field to look in this column, or a list of all the values it has. */
  readonly filter?: "text" | "choice";
}
export interface Sort {
  readonly id: string;
  readonly down: boolean;
}
/** Text to look for, or the values that are let through. */
export type Filters = Readonly<Record<string, string | readonly string[]>>;

/** A value as text, the way people of this language write it. */
export function textOf(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return value.toLocaleString(pageLocale());
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toLocaleDateString(pageLocale(), { day: "numeric", month: "short", year: "numeric" });
  return typeof value === "boolean" ? (value ? "Yes" : "No") : value;
}

/** What is left after looking and filtering, in order. The rows of the caller are not touched. */
export function arrange<T>(rows: readonly T[], columns: readonly TableColumn<T>[], sorts: readonly Sort[], filters: Filters = {}, query = ""): readonly T[] {
  const tests: ((row: T) => boolean)[] = [];
  for (const [id, wanted] of Object.entries(filters)) {
    const column = columns.find((c) => c.id === id);
    if (!column || !wanted.length) continue;
    if (typeof wanted === "string") {
      const words = plain(wanted.trim());
      tests.push((row) => plain(textOf(column.value(row))).includes(words));
    } else {
      const some = new Set(wanted);
      tests.push((row) => some.has(textOf(column.value(row))));
    }
  }
  // Every word has to be somewhere in the row, in any column.
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length) {
    tests.push((row) => {
      const all = columns.map((c) => plain(textOf(c.value(row)))).join("\n");
      return words.every((w) => all.includes(w));
    });
  }
  const left = tests.length ? rows.filter((row) => tests.every((t) => t(row))) : rows;
  const keys = sorts.flatMap(({ id, down }) => {
    const column = columns.find((c) => c.id === id);
    return column ? [{ down, of: left.map((row) => keyOf(column.value(row))) }] : [];
  });
  if (!keys.length) return left;
  const order = left.map((_, i) => i);
  order.sort((a, b) => {
    for (const { down, of } of keys) {
      const [x, y] = [of[a]!, of[b]!];
      if (x === y) continue;
      // Nothing goes last, whichever way it is sorted.
      if (x === null) return 1;
      if (y === null) return -1;
      const by = typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
      if (by) return down ? -by : by;
    }
    return a - b;
  });
  return order.map((i) => left[i]!);
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const keyOf = (v: CellValue): string | number | null => {
  if (v instanceof Date) v = v.getTime();
  if (typeof v === "boolean") return Number(v);
  return v === null || v === undefined || v === "" || Number.isNaN(v) ? null : v;
};

/** Up, down, and then as it came. With `more` it is sorted by this after what it is sorted by already. */
export function nextSort(sorts: readonly Sort[], id: string, more: boolean): readonly Sort[] {
  const old = sorts.find((s) => s.id === id);
  const next = !old ? { id, down: false } : !old.down ? { id, down: true } : null;
  if (!more) return next ? [next] : [];
  return old ? sorts.flatMap((s) => (s.id === id ? (next ? [next] : []) : [s])) : [...sorts, { id, down: false }];
}

export interface GridOptions {
  /** Without the header, which is row -1. */
  readonly rows: number;
  readonly columns: number;
  readonly reveal: (row: number, column: number) => void;
  readonly page: () => number;
  /** Enter. */
  readonly onEnter: (row: number, column: number, event: KeyboardEvent<HTMLElement>) => void;
  /** Space, and the arrows with Shift held down. */
  readonly onMark?: ((row: number, range: boolean) => void) | undefined;
  readonly onMarkAll?: (() => void) | undefined;
  /** A key the grid does not know. True when it was for something. */
  readonly onOther?: (row: number, column: number, event: KeyboardEvent<HTMLElement>) => boolean;
}

/** One cell has the attention while the focus stays on the grid, so cells can come and go as it scrolls. */
export function useGrid(id: string, options: GridOptions) {
  const [at, setAt] = useState<readonly [row: number, column: number] | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const { rows, columns } = options;
  const row = at ? Math.min(at[0], rows - 1) : 0;
  const column = at ? Math.min(at[1], columns - 1) : 0;
  const go = useLatest((r: number, c: number, show = true) => {
    setAt([r, c]);
    if (show) options.reveal(r, c);
  });
  const cellId = (r: number, c: number) => `${id}c${r}-${c}`;
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const from = e.target as HTMLElement;
    if (e.defaultPrevented || from.closest("[popover],dialog")) return;
    if (from !== grid.current) {
      // Something inside a cell has the focus. Escape brings it back to the grid.
      if (e.key !== "Escape") return;
      e.preventDefault();
      grid.current?.focus({ preventScroll: true });
      return;
    }
    if (e.altKey) {
      if (options.onOther?.(row, column, e)) e.preventDefault();
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    const on = isRtl(grid.current) ? "ArrowLeft" : "ArrowRight";
    const last = rows - 1;
    const move = (r: number, c: number) => {
      if (e.shiftKey && r !== row && r >= 0) options.onMark?.(r, true);
      go(r, c);
    };
    if (e.key === "ArrowDown") move(mod ? last : Math.min(last, row + 1), column);
    else if (e.key === "ArrowUp") move(mod ? 0 : Math.max(-1, row - 1), column);
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") go(row, Math.max(0, Math.min(columns - 1, mod ? (e.key === on ? columns : 0) : column + (e.key === on ? 1 : -1))));
    else if (e.key === "Home") go(mod ? Math.min(0, last) : row, 0);
    else if (e.key === "End") go(mod ? last : row, columns - 1);
    else if (e.key === "PageDown") move(Math.min(last, Math.max(0, row) + options.page()), column);
    else if (e.key === "PageUp") move(Math.max(Math.min(0, last), row - options.page()), column);
    else if (e.key === "Enter" || e.key === "F2") options.onEnter(row, column, e);
    else if (e.key === " " && row >= 0) options.onMark?.(row, e.shiftKey);
    else if (mod && e.key.toLowerCase() === "a" && options.onMarkAll) options.onMarkAll();
    else if (!options.onOther?.(row, column, e)) return;
    e.preventDefault();
  };
  return {
    row, column, go, cellId, grid,
    /** Nothing is pointed at before the grid was used. */
    used: at !== null,
    gridProps: {
      ref: grid, role: "grid", tabIndex: 0, "aria-activedescendant": columns ? cellId(row, column) : undefined, onKeyDown,
    } as const,
  };
}

/** Rows that are marked, by their keys: one by one, from here to there, or all that can be seen. */
export function useMarked(keys: readonly string[], marked: ReadonlySet<string>, onChange: (marked: ReadonlySet<string>) => void) {
  const from = useRef<string | null>(null);
  const count = useMemo(() => keys.reduce((n, k) => n + Number(marked.has(k)), 0), [keys, marked]);
  const mark = useLatest((index: number, range: boolean) => {
    const key = keys[index];
    if (key === undefined) return;
    const next = new Set(marked);
    const start = range && from.current !== null ? keys.indexOf(from.current) : -1;
    if (start >= 0) for (let i = Math.min(start, index); i <= Math.max(start, index); i++) next.add(keys[i]!);
    else {
      if (!next.delete(key)) next.add(key);
      from.current = key;
    }
    onChange(next);
  });
  /** All that can be seen, or none of them. What is hidden by a filter keeps its mark. */
  const markAll = useLatest(() => {
    const next = new Set(marked);
    for (const k of keys) count === keys.length ? next.delete(k) : next.add(k);
    onChange(next);
  });
  return { count, all: count > 0 && count === keys.length, some: count > 0 && count < keys.length, mark, markAll };
}
