import { createElement, useEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { baseStyle } from "../style";
import { focusRing } from "./look";

type Tag = "div" | "section" | "main" | "nav" | "ul" | "ol" | "li" | "header" | "footer" | "span";
interface Box extends HTMLAttributes<HTMLElement> {
  readonly as?: Tag;
  /** Space between two of them, in pixels. */
  readonly gap?: number;
  readonly children?: ReactNode;
}
const ALIGN = {
  start: baseStyle({ alignItems: "flex-start" }), center: baseStyle({ alignItems: "center" }), end: baseStyle({ alignItems: "flex-end" }), stretch: baseStyle({ alignItems: "stretch" }), baseline: baseStyle({ alignItems: "baseline" }),
};
const JUSTIFY = { start: baseStyle({ justifyContent: "flex-start" }), center: baseStyle({ justifyContent: "center" }), end: baseStyle({ justifyContent: "flex-end" }), between: baseStyle({ justifyContent: "space-between" }) };

export interface StackProps extends Box {
  /** Beside each other instead of below. */
  readonly row?: boolean;
  /** Where they stand across the direction. */
  readonly align?: keyof typeof ALIGN;
  /** Where they stand along the direction. */
  readonly justify?: keyof typeof JUSTIFY;
  /** What does not fit goes to the next line. */
  readonly wrap?: boolean;
}
/** One after the other, with the same space between. */
export function Stack({ as = "div", row = false, gap = 12, align = row ? "center" : "stretch", justify = "start", wrap = false, className, style, ...rest }: StackProps) {
  return createElement(as, { ...rest, ...baseStyle({ display: "flex", flexDirection: row ? "row" : "column", flexWrap: wrap ? "wrap" : "nowrap", gap, minW: 0, p: 0, m: 0, listStyle: "none" }, ALIGN[align], JUSTIFY[justify], { className, style }) });
}

export interface GridProps extends Box {
  /** As many as fit, none narrower than this. */
  readonly min?: number;
  /** Always so many. */
  readonly columns?: number;
}
/** Columns of the same width. With `min` they follow the width of the place they are in, not of the screen. */
export function Grid({ as = "div", min = 220, columns, gap = 16, className, style, ...rest }: GridProps) {
  return createElement(as, {
    ...rest,
    ...baseStyle({ display: "grid", gap, minW: 0, p: 0, m: 0, listStyle: "none", columns: "var(--columns)" }, { className, style: { "--columns": columns ? `repeat(${columns}, minmax(0, 1fr))` : `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))`, ...style } as object }),
  });
}

export interface ScrollAreaProps extends HTMLAttributes<HTMLDivElement> {
  /** What is in it. With a name it is a place of its own for a screen reader. */
  readonly label?: string;
  /** To the side instead of up and down. */
  readonly sideways?: boolean;
  readonly children: ReactNode;
}
const edge = baseStyle({ position: "absolute", pointerEvents: "none", opacity: 0, transition: "opacity", duration: "fast", z: 1 });
/** Scrolls as the system does. A line and a little shade at an edge say that there is more behind it. */
export function ScrollArea({ label, sideways = false, children, className, style, ...rest }: ScrollAreaProps) {
  const box = useRef<HTMLDivElement>(null);
  const [before, after] = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)];
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const look = () => {
      const at = Math.abs(sideways ? el.scrollLeft : el.scrollTop);
      const most = sideways ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      if (before.current) before.current.style.opacity = at > 1 ? "1" : "0";
      if (after.current) after.current.style.opacity = at < most - 1 ? "1" : "0";
      // The arrow keys only scroll what has the focus, and what does not scroll has no need of it.
      if (most > 1 && !el.querySelector("a[href],button,input,select,textarea,[tabindex]")) el.tabIndex = 0;
      else el.removeAttribute("tabindex");
    };
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(el);
    if (el.firstElementChild) sizes.observe(el.firstElementChild);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, [sideways, before, after]);
  return (
    <div {...rest} {...baseStyle({ position: "relative", display: "grid", rows: "minmax(0, 1fr)", columns: "minmax(0, 1fr)", minW: 0, minH: 0 }, { className, style })}>
      <span ref={before} aria-hidden="true" {...(sideways
        ? baseStyle(edge, { insetY: 0, start: 0, w: 14, borderS: "line-strong", backgroundImage: { default: "linear-gradient(to right, $shade, transparent)", rtl: "linear-gradient(to left, $shade, transparent)" } })
        : baseStyle(edge, { insetX: 0, top: 0, h: 12, borderT: "line-strong", backgroundImage: "linear-gradient($shade, transparent)" }))} />
      <div ref={box} role={label ? "region" : undefined} aria-label={label} {...baseStyle(focusRing, { minW: 0, minH: 0, overflowX: sideways ? "auto" : "hidden", overflowY: sideways ? "hidden" : "auto", overscrollBehavior: "contain", scrollbarWidth: "thin", scrollbarColor: "$line-control transparent", outlineOffset: { focus: -2 } })}>
        <div {...(sideways ? baseStyle({ w: "max-content", minW: "100%" }) : {})}>{children}</div>
      </div>
      <span ref={after} aria-hidden="true" {...(sideways
        ? baseStyle(edge, { insetY: 0, end: 0, w: 14, borderE: "line-strong", backgroundImage: { default: "linear-gradient(to left, $shade, transparent)", rtl: "linear-gradient(to right, $shade, transparent)" } })
        : baseStyle(edge, { insetX: 0, bottom: 0, h: 12, borderB: "line-strong", backgroundImage: "linear-gradient(transparent, $shade)" }))} />
    </div>
  );
}
