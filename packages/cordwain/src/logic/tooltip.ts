import { useId, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { useEvent, useLatest } from "./dom";
import { usePanel } from "./overlay";
import type { Placement } from "./position";

const DELAY = 500;
/** After one tooltip was read, its neighbours show at once. */
const WARM = 400;
let lastClosed = -Infinity;
let shownNow: (() => void) | null = null;

export interface TooltipOptions {
  readonly placement?: Placement;
  readonly disabled?: boolean;
}

/** A short text beside a control, for the mouse and for the keyboard. Touch has none: there is nothing to hover with. */
export function useTooltip({ placement = {}, disabled = false }: TooltipOptions) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLElement>(null);
  const timer = useRef(0);
  const id = useId();
  const hide = useLatest(() => {
    clearTimeout(timer.current);
    if (!open) return;
    setOpen(false);
    lastClosed = performance.now();
    if (shownNow === hide) shownNow = null;
  });
  const show = () => {
    // Never on top of the menu or dialog that the same control has opened.
    if (disabled || anchor.current?.getAttribute("aria-expanded") === "true") return;
    shownNow?.();
    shownNow = hide;
    setOpen(true);
  };
  const panel = usePanel({
    open: open && !disabled, anchor, placement: { side: "bottom", align: "center", gap: 6, ...placement }, outside: "through", passive: true, onClose: hide,
  });
  useEvent("scroll", hide, open, { capture: true, passive: true });
  return {
    open: open && !disabled, mounted: panel.mounted,
    panelProps: { ...panel.props, id, role: "tooltip" } as const,
    anchorProps: {
      ref: anchor as React.RefObject<never>,
      onPointerEnter(e: PointerEvent) {
        if (e.pointerType !== "mouse" || e.buttons) return;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(show, performance.now() - lastClosed < WARM ? 0 : DELAY);
      },
      onPointerLeave: hide,
      onPointerDown: hide,
      onFocus(e: FocusEvent<HTMLElement>) {
        if (e.currentTarget.matches(":focus-visible")) show();
      },
      onBlur: hide,
    },
    id,
  };
}
