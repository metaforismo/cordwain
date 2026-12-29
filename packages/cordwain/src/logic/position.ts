import { isRtl } from "./dom";

export type Side = "top" | "bottom" | "start" | "end";
export interface Placement {
  readonly side?: Side;
  /** Along the edge: from its start, centred, or to its end. */
  readonly align?: "start" | "center" | "end";
  /** Distance from the anchor in pixels. */
  readonly gap?: number;
  /** At least as wide as the anchor. */
  readonly matchWidth?: boolean;
}
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
export interface Placed {
  readonly left: number;
  readonly top: number;
  readonly maxHeight: number;
  readonly side: "top" | "bottom" | "left" | "right";
  /** Where the panel grows from, inside itself. */
  readonly origin: string;
}

const EDGE = 8;

/** Where a panel goes: on the asked side when it fits or when no side is better, and always inside the view. */
export function placeBox(anchor: Box, panel: { width: number; height: number }, view: Box, { side = "bottom", align = "start", gap = 6 }: Placement, rtl: boolean): Placed {
  const room = {
    top: anchor.top - view.top - gap - EDGE,
    bottom: view.top + view.height - anchor.top - anchor.height - gap - EDGE,
    left: anchor.left - view.left - gap - EDGE,
    right: view.left + view.width - anchor.left - anchor.width - gap - EDGE,
  };
  const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" } as const;
  let at: Placed["side"] = side === "start" ? (rtl ? "right" : "left") : side === "end" ? (rtl ? "left" : "right") : side;
  const upright = at === "top" || at === "bottom";
  const need = upright ? panel.height : panel.width;
  if (need > room[at] && room[opposite[at]] > room[at]) at = opposite[at];

  const maxHeight = Math.max(80, Math.min(view.height - 2 * EDGE, upright ? room[at] : view.height - 2 * EDGE));
  const height = Math.min(panel.height, maxHeight);
  const inside = (value: number, size: number, from: number, length: number) => Math.max(from + EDGE, Math.min(value, from + length - size - EDGE));
  const fromLeft = (align === "start") !== rtl;

  let left: number;
  let top: number;
  if (upright) {
    top = at === "bottom" ? anchor.top + anchor.height + gap : anchor.top - gap - height;
    left = align === "center" ? anchor.left + anchor.width / 2 - panel.width / 2 : fromLeft ? anchor.left : anchor.left + anchor.width - panel.width;
  } else {
    left = at === "right" ? anchor.left + anchor.width + gap : anchor.left - gap - panel.width;
    top = align === "center" ? anchor.top + anchor.height / 2 - height / 2 : align === "start" ? anchor.top : anchor.top + anchor.height - height;
  }
  left = inside(left, panel.width, view.left, view.width);
  top = inside(top, height, view.top, view.height);

  const between = (value: number, size: number) => `${Math.round(Math.max(0, Math.min(size, value)))}px`;
  const origin = upright
    ? `${between(anchor.left + anchor.width / 2 - left, panel.width)} ${at === "bottom" ? "0px" : "100%"}`
    : `${at === "right" ? "0px" : "100%"} ${between(anchor.top + anchor.height / 2 - top, height)}`;
  return { left: Math.round(left), top: Math.round(top), maxHeight: Math.floor(maxHeight), side: at, origin };
}

function viewBox(): Box {
  // The part that is really visible, without the keyboard of a phone.
  const v = window.visualViewport;
  return v ? { left: v.offsetLeft, top: v.offsetTop, width: v.width, height: v.height } : { left: 0, top: 0, width: innerWidth, height: innerHeight };
}

/** Keeps a panel in the top layer beside its anchor until the returned function is called. Writes to the element, never renders. */
export function anchorPanel(panel: HTMLElement, anchor: Element | Box, placement: Placement, lost?: () => void): () => void {
  const isElement = anchor instanceof Element;
  let frame = 0;
  const update = () => {
    frame = 0;
    const box: Box = isElement ? anchor.getBoundingClientRect() : anchor;
    const view = viewBox();
    if (isElement && (!anchor.isConnected || box.top > view.top + view.height || box.top + box.height < view.top)) {
      lost?.();
      return;
    }
    if (placement.matchWidth) panel.style.minWidth = `${Math.round(box.width)}px`;
    panel.style.maxHeight = "";
    const placed = placeBox(box, { width: panel.offsetWidth, height: panel.offsetHeight }, view, placement, isRtl(isElement ? anchor : panel));
    panel.style.left = `${placed.left}px`;
    panel.style.top = `${placed.top}px`;
    panel.style.maxHeight = `${placed.maxHeight}px`;
    panel.style.transformOrigin = placed.origin;
    panel.dataset.side = placed.side;
  };
  const later = () => {
    frame ||= requestAnimationFrame(update);
  };
  update();
  const scrolled = (event: Event) => {
    if (!(event.target instanceof Node && panel.contains(event.target))) later();
  };
  const sizes = new ResizeObserver(later);
  sizes.observe(panel);
  if (isElement) sizes.observe(anchor);
  addEventListener("scroll", scrolled, { capture: true, passive: true });
  addEventListener("resize", later);
  visualViewport?.addEventListener("resize", later);
  visualViewport?.addEventListener("scroll", later);
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    removeEventListener("scroll", scrolled, true);
    removeEventListener("resize", later);
    visualViewport?.removeEventListener("resize", later);
    visualViewport?.removeEventListener("scroll", later);
  };
}
