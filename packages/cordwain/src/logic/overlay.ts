import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useLatest, whenSettled } from "./dom";
import { useLayer, type CloseReason } from "./layers";
import { anchorPanel, type Box, type Placement } from "./position";

/**
 * Keeps something in the page until it has finished leaving. Opening again on the way turns it around where it is.
 * `leave` is what makes it go: hiding the popover, closing the dialog. When it returns true, it calls `done` itself.
 * `gone` is told when it has left.
 */
export function usePresence(open: boolean, element: RefObject<HTMLElement | null>, enter: (el: HTMLElement) => void, leave: (el: HTMLElement, done: () => void) => boolean | void, gone?: () => void): boolean {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const enterNow = useLatest(enter);
  const leaveNow = useLatest(leave);
  const goneNow = useLatest(() => gone?.());
  useLayoutEffect(() => {
    const el = element.current;
    if (!mounted || !el) return undefined;
    if (open) {
      enterNow(el);
      return undefined;
    }
    let waiting = true;
    const done = () => {
      if (!waiting) return;
      waiting = false;
      setMounted(false);
      goneNow();
    };
    const stop = leaveNow(el, done) ? undefined : whenSettled(el, done);
    return () => {
      waiting = false;
      stop?.();
    };
  }, [open, mounted, element, enterNow, leaveNow, goneNow]);
  return open || mounted;
}

export interface PanelOptions {
  readonly open: boolean;
  readonly onClose: (reason: CloseReason) => void;
  readonly anchor: RefObject<HTMLElement | null>;
  /** A point on the page instead of the anchor, for a menu under the pointer. */
  readonly point?: Box | null;
  readonly placement: Placement;
  readonly outside?: "swallow" | "through";
  readonly passive?: boolean;
  readonly onEnter?: (panel: HTMLElement) => void;
}

/** A panel in the browser's top layer: above everything, clipped by nothing, and still a child of where it is written. */
export function usePanel({ open, onClose, anchor, point, placement, outside = "swallow", passive = false, onEnter }: PanelOptions) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useLatest(onClose);
  const mounted = usePresence(
    open,
    panel,
    (el) => {
      if (!el.matches(":popover-open")) el.showPopover();
    },
    (el) => {
      if (el.matches(":popover-open")) el.hidePopover();
    },
  );
  const { side, align, gap, matchWidth } = placement;
  const entered = useLatest(onEnter ?? (() => undefined));
  useLayoutEffect(() => {
    const el = panel.current;
    const at = point ?? anchor.current;
    if (!open || !el || !at) return undefined;
    const stop = anchorPanel(el, at, { ...(side && { side }), ...(align && { align }), ...(gap !== undefined && { gap }), ...(matchWidth && { matchWidth }) }, () => close("outside"));
    entered(el);
    return stop;
  }, [open, mounted, point, anchor, side, align, gap, matchWidth, close, entered]);
  useLayer(open, {
    close: onClose,
    contains: (node) => (panel.current?.contains(node) ?? false) || (!point && (anchor.current?.contains(node) ?? false)),
    outside,
    passive,
  });
  return { ref: panel, mounted, props: { ref: panel, popover: "manual" } as const };
}

/** Open or not, with the value from outside when there is one. */
export function useOpen(controlled: boolean | undefined, onChange: ((open: boolean) => void) | undefined): [boolean, (open: boolean) => void] {
  const [own, setOwn] = useState(false);
  const change = useLatest(onChange ?? (() => undefined));
  const set = useCallback((next: boolean) => {
    setOwn(next);
    change(next);
  }, [change]);
  return [controlled ?? own, set];
}
