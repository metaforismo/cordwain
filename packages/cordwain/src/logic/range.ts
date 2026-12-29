import { useRef, type KeyboardEvent, type RefObject } from "react";
import { isRtl } from "./dom";
import { useDrag } from "./drag";

export type Pair = readonly [from: number, to: number];
export interface RangeOptions {
  readonly value: Pair;
  readonly onChange: (value: Pair) => void;
  /** Once, when it is let go or the key comes up. */
  readonly onCommit?: ((value: Pair) => void) | undefined;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** How far apart the two always are. */
  readonly gap?: number;
  readonly disabled?: boolean;
  /** Width of a thumb in pixels, which the track is shorter by. */
  readonly thumb: () => number;
}

/** Two ends of a range on one line. A press takes the nearer one, and what lies between them can be moved as a whole. */
export function useRange({ value, onChange, onCommit, min = 0, max = 100, step = 1, gap = 0, disabled = false, thumb }: RangeOptions) {
  const track = useRef<HTMLDivElement>(null);
  const thumbs = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)] as const;
  const held = useRef({ which: 0 as 0 | 1 | 2, from: value, x: 0, last: value });
  const decimals = (String(step).split(".")[1] ?? "").length;
  const snap = (v: number) => Number((min + Math.round((v - min) / step) * step).toFixed(decimals));
  const part = (v: number) => (max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0);

  const place = (which: 0 | 1, to: number, from: Pair = value): Pair => {
    const v = snap(to);
    return which === 0 ? [Math.max(min, Math.min(v, from[1] - gap)), from[1]] : [from[0], Math.min(max, Math.max(v, from[0] + gap))];
  };
  const put = (next: Pair) => {
    if (next[0] === held.current.last[0] && next[1] === held.current.last[1]) return;
    held.current.last = next;
    onChange(next);
  };
  const valueAt = (x: number) => {
    const box = track.current!.getBoundingClientRect();
    const inner = box.width - thumb();
    const along = (x - box.left - thumb() / 2) / Math.max(1, inner);
    return min + (isRtl(track.current) ? 1 - along : along) * (max - min);
  };
  const drag = useDrag({
    onStart: (e) => {
      if (disabled || !track.current) return false;
      e.preventDefault();
      const at = valueAt(e.clientX);
      const reach = (thumb() / 2 / track.current.clientWidth) * (max - min);
      const [a, b] = value;
      const between = at > a + reach && at < b - reach && e.target instanceof Element && e.target.closest("[data-between]") !== null;
      // Both on one place: the side it is pulled to decides, so take the one that can move.
      const nearer = Math.abs(at - a) < Math.abs(at - b) || (a === b && at < a) || (a === b && b === max) ? 0 : 1;
      held.current = { which: between ? 2 : nearer, from: value, x: at, last: value };
      if (!between) {
        thumbs[nearer].current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
        // Taken by its edge, it does not jump under the finger.
        const off = at - value[nearer];
        held.current.x = Math.abs(off) > reach ? 0 : off;
        if (Math.abs(off) > reach) put(place(nearer, at));
      }
      return true;
    },
    onMove: ({ event }) => {
      const h = held.current;
      const at = valueAt(event.clientX);
      if (h.which === 2) {
        const width = h.from[1] - h.from[0];
        const start = Math.max(min, Math.min(max - width, snap(h.from[0] + at - h.x)));
        put([start, Number((start + width).toFixed(decimals))]);
      } else put(place(h.which, at - h.x));
    },
    onEnd: ({ cancelled }) => {
      const h = held.current;
      if (cancelled) put(h.from);
      else if (h.last[0] !== h.from[0] || h.last[1] !== h.from[1]) onCommit?.(h.last);
    },
  });

  const keyed = useRef(false);
  const thumbProps = (which: 0 | 1) => ({
    ref: thumbs[which] as RefObject<HTMLSpanElement | null>,
    role: "slider",
    tabIndex: disabled ? -1 : 0,
    "aria-disabled": disabled || undefined,
    "aria-orientation": "horizontal",
    "aria-valuenow": value[which],
    "aria-valuemin": which === 0 ? min : value[0] + gap,
    "aria-valuemax": which === 0 ? value[1] - gap : max,
    onKeyDown(e: KeyboardEvent) {
      if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
      const on = isRtl(track.current) ? "ArrowLeft" : "ArrowRight";
      const back = isRtl(track.current) ? "ArrowRight" : "ArrowLeft";
      const page = Math.max(step, (max - min) / 10);
      const by = e.key === on || e.key === "ArrowUp" ? (e.shiftKey ? step * 10 : step) : e.key === back || e.key === "ArrowDown" ? -(e.shiftKey ? step * 10 : step) : e.key === "PageUp" ? page : e.key === "PageDown" ? -page : null;
      const to = by !== null ? value[which] + by : e.key === "Home" ? min : e.key === "End" ? max : null;
      if (to === null) return;
      e.preventDefault();
      const next = place(which, to);
      if (next[which] === value[which]) return;
      keyed.current = true;
      held.current.last = next;
      onChange(next);
    },
    onKeyUp() {
      if (!keyed.current) return;
      keyed.current = false;
      onCommit?.(held.current.last);
    },
  }) as const;
  return { track, trackProps: { ref: track, onPointerDown: drag.onPointerDown } as const, thumbProps, part };
}
