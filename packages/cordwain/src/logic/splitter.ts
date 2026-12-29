import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { isRtl, useLatest } from "./dom";
import { useDrag } from "./drag";

export interface SplitterOptions {
  /** Size of the fixed pane in pixels. */
  readonly size: number;
  /** Where a double click or Enter puts it back. */
  readonly defaultSize: number;
  readonly min: number;
  readonly max: number;
  /** Which pane has the size. The other one takes the rest. */
  readonly fixed?: "start" | "end";
  /** Side by side, or one above the other. */
  readonly direction?: "row" | "column";
  /** Least room for the other pane. */
  readonly rest?: number;
  /** Once, when the drag or the key is done. While it moves only a CSS variable changes. */
  readonly onChange: (size: number) => void;
}

/** The line between two panes. */
export function useSplitter({ size, defaultSize, min, max, fixed = "start", direction = "row", rest = 0, onChange }: SplitterOptions) {
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const now = useRef(size);
  const from = useRef({ size: 0, sign: 1 });
  const row = direction === "row";
  const clamp = (v: number) => {
    const el = root.current;
    const room = el ? (row ? el.clientWidth : el.clientHeight) - rest : Infinity;
    return Math.round(Math.max(min, Math.min(max, Math.max(min, room), v)));
  };
  const write = (v: number) => {
    now.current = v;
    root.current?.style.setProperty("--split", `${v}px`);
    line.current?.setAttribute("aria-valuenow", String(v));
    line.current?.setAttribute("aria-valuetext", `${v} pixels`);
  };
  useLayoutEffect(() => write(size), [size]);
  // A narrower window takes from the fixed pane once the other one has no more to give.
  const fit = useLatest(() => {
    const el = root.current;
    if (el && (row ? el.clientWidth : el.clientHeight) > 0) write(clamp(size));
  });
  useLayoutEffect(() => {
    if (!root.current) return undefined;
    const sizes = new ResizeObserver(fit);
    sizes.observe(root.current);
    return () => sizes.disconnect();
  }, [fit]);

  const commit = (v: number) => {
    write(clamp(v));
    if (now.current !== size) onChange(now.current);
  };
  const drag = useDrag({
    onStart: (e) => {
      e.preventDefault();
      line.current?.focus({ preventScroll: true });
      const backwards = (row && isRtl(root.current)) !== (fixed === "end");
      from.current = { size: now.current, sign: backwards ? -1 : 1 };
      root.current?.setAttribute("data-dragging", "");
    },
    onMove: ({ dx, dy }) => write(clamp(from.current.size + (row ? dx : dy) * from.current.sign)),
    onEnd: ({ cancelled }) => {
      root.current?.removeAttribute("data-dragging");
      commit(cancelled ? from.current.size : now.current);
    },
  });
  return {
    rootProps: { ref: root },
    lineProps: {
      ref: line,
      role: "separator",
      tabIndex: 0,
      // The line stands when the panes are side by side.
      "aria-orientation": row ? "vertical" : "horizontal",
      "aria-valuemin": min,
      "aria-valuemax": max,
      onPointerDown: drag.onPointerDown,
      onDoubleClick: () => commit(defaultSize),
      onKeyDown(e: KeyboardEvent<HTMLElement>) {
        const sign = (row && isRtl(root.current)) !== (fixed === "end") ? -1 : 1;
        const by = e.shiftKey ? 32 : 8;
        const steps: Record<string, number> = row ? { ArrowRight: by, ArrowLeft: -by } : { ArrowDown: by, ArrowUp: -by };
        const step = steps[e.key];
        if (step !== undefined) commit(now.current + step * sign);
        else if (e.key === "Home") commit(min);
        else if (e.key === "End") commit(max);
        else if (e.key === "Enter") commit(defaultSize);
        else return;
        e.preventDefault();
      },
    },
  } as const;
}
