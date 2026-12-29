import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useLatest } from "./dom";

export interface VirtualOptions {
  readonly count: number;
  /** Height of every row, or of each one. */
  readonly size: number | ((index: number) => number);
  readonly scroller: RefObject<HTMLElement | null>;
  /** Rows drawn beyond the edge, in pixels. */
  readonly overscan?: number;
  /** Space above the first and below the last row. A header that stays counts as space above. */
  readonly padding?: number;
  /** Space below the last row, when it is not the same. */
  readonly after?: number;
}

export interface Rows {
  /** Top of a row. `count` gives the end of the last one. */
  top(index: number): number;
  /** The row at a height. */
  at(y: number): number;
  readonly total: number;
}

/** Tops of all rows. One division when they are equal, a sum and a search when they are not. */
export function measure(count: number, size: VirtualOptions["size"]): Rows {
  if (typeof size === "number") {
    return { top: (i) => i * size, at: (y) => Math.max(0, Math.min(count - 1, Math.floor(y / size))), total: count * size };
  }
  const tops = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) tops[i + 1] = tops[i]! + size(i);
  return {
    top: (i) => tops[i]!,
    at(y) {
      let [low, high] = [0, count - 1];
      while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (tops[middle]! <= y) low = middle;
        else high = middle - 1;
      }
      return Math.max(0, low);
    },
    total: tops[count]!,
  };
}

/**
 * Which rows to draw. Scrolling inside what is drawn renders nothing: only when the edge comes near is there a new range,
 * and it reaches one more overscan ahead.
 */
export function useVirtual({ count, size, scroller, overscan = 240, padding = 0, after = padding }: VirtualOptions) {
  const rows = useMemo(() => measure(count, size), [count, size]);
  const [range, setRange] = useState<readonly [number, number]>([0, 0]);
  const drawn = useRef(range);
  const update = useLatest((force: boolean) => {
    const el = scroller.current;
    if (!el || !count) return;
    const [from, to] = [el.scrollTop - padding, el.scrollTop - padding + el.clientHeight];
    const [a, b] = drawn.current;
    const covered = rows.top(Math.min(a, count)) <= Math.max(0, from) && rows.top(Math.min(b, count)) >= Math.min(rows.total, to);
    if (covered && !force) return;
    const next = [rows.at(Math.max(0, from - overscan)), Math.min(count, rows.at(to + overscan) + 1)] as const;
    drawn.current = next;
    setRange((old) => (old[0] === next[0] && old[1] === next[1] ? old : next));
  });
  useLayoutEffect(() => update(true), [rows, update]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const scrolled = () => update(false);
    const sizes = new ResizeObserver(() => update(true));
    sizes.observe(el);
    el.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener("scroll", scrolled);
    };
  }, [scroller, update]);

  /** Scrolls just enough to show a row. */
  const reveal = useLatest((index: number, block: "nearest" | "center" = "nearest") => {
    const el = scroller.current;
    if (!el || index < 0 || index >= count) return;
    const [top, bottom] = [rows.top(index) + padding, rows.top(index + 1) + padding];
    if (block === "center") el.scrollTop = (top + bottom - el.clientHeight) / 2;
    else if (top - padding < el.scrollTop) el.scrollTop = top - padding;
    else if (bottom + after > el.scrollTop + el.clientHeight) el.scrollTop = bottom + after - el.clientHeight;
    update(false);
  });
  const start = Math.min(range[0], count);
  const end = Math.min(range[1], count);
  return { start, end, top: rows.top, height: (i: number) => rows.top(i + 1) - rows.top(i), total: rows.total, reveal };
}
