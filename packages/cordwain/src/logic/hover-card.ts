import { useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { useLatest } from "./dom";
import { usePanel } from "./overlay";
import type { Placement } from "./position";

export interface HoverCardOptions {
  readonly placement?: Placement;
  /** Milliseconds of rest before it opens. */
  readonly delay?: number;
}

/**
 * More about something, while the pointer rests on it. The pointer can go into it, so it waits a moment before it leaves.
 * It is an extra: whatever is in it has to be reachable by following the link as well.
 */
export function useHoverCard({ placement = {}, delay = 450 }: HoverCardOptions) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLElement>(null);
  const timer = useRef(0);
  const later = (next: boolean, wait: number) => {
    clearTimeout(timer.current);
    if (next !== open) timer.current = window.setTimeout(() => setOpen(next), wait);
  };
  const close = useLatest(() => {
    clearTimeout(timer.current);
    setOpen(false);
  });
  useLayoutEffect(() => () => clearTimeout(timer.current), []);
  const panel = usePanel({ open, anchor, placement: { gap: 8, ...placement }, outside: "through", passive: true, onClose: close });
  return {
    open, mounted: panel.mounted,
    anchorProps: {
      ref: anchor as React.RefObject<never>,
      onPointerEnter: (e: PointerEvent) => e.pointerType === "mouse" && later(true, delay),
      onPointerLeave: (e: PointerEvent) => e.pointerType === "mouse" && later(false, 220),
      onPointerDown: close,
      onFocus: (e: FocusEvent<HTMLElement>) => e.currentTarget.matches(":focus-visible") && later(true, delay),
      onBlur: (e: FocusEvent) => !panel.ref.current?.contains(e.relatedTarget) && close(),
    },
    panelProps: {
      ...panel.props,
      onPointerEnter: () => later(true, 0),
      onPointerLeave: () => later(false, 220),
      onBlur: (e: FocusEvent) => !panel.ref.current?.contains(e.relatedTarget) && e.relatedTarget !== anchor.current && close(),
    },
  };
}
