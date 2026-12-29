import { Children, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useCarousel } from "../logic/carousel";
import { EndIcon, StartIcon } from "./icons";
import { IconButton } from "./icon-button";
import { focusRing, hidden, sewn } from "./look";

export interface CarouselProps extends Classes {
  /** What they are together: "Photographs of the pair". */
  readonly label: string;
  /** One child for each slide. */
  readonly children: ReactNode;
  /** Width of a slide. A bit of the next one says that there is more. */
  readonly slide?: number | `${number}%`;
  readonly gap?: number;
}

/** Things side by side, a few at a time. It never moves on its own. */
export function Carousel({ label, children, slide = "100%", gap = 12, className, style }: CarouselProps) {
  const slides = Children.toArray(children);
  const { at, ends, go, rowProps } = useCarousel(slides.length);
  const all = ends.start && ends.end;
  return (
    <section aria-roledescription="carousel" aria-label={label} {...baseStyle({ display: "grid", gap: 10, minW: 0 }, { className, style })}>
      <div
        {...rowProps} tabIndex={all ? -1 : 0} role="group" aria-label={`${label}, slides`}
        {...baseStyle(focusRing, { display: "flex", gap, minW: 0, overflowX: "auto", overflowY: "hidden", scrollSnapType: "x mandatory", scrollbarWidth: "none", overscrollBehavior: "auto contain", r: "lg", cursor: all ? "auto" : "grab", userSelect: "none" })}
      >
        {slides.map((s, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} {...baseStyle({ w: slide, shrink: 0, minW: 0, scrollSnapAlign: "start" })}>{s}</div>
        ))}
      </div>
      {!all && (
        <div {...baseStyle({ display: "flex", alignItems: "center", gap: 8 })}>
          {/* A hole for each slide, and the thread at the one that is shown. */}
          <div aria-hidden="true" {...baseStyle({ display: "flex", alignItems: "center", grow: 1, minW: 0, overflow: "hidden" })}>
            {slides.length <= 24 ? slides.map((_, i) => (
              <span key={i} onClick={() => go(i)} {...baseStyle({ display: "grid", placeItems: "center", h: 24, w: 18, shrink: 1, cursor: "pointer" })}>
                <span {...(i === at ? baseStyle(sewn, { w: 15, h: "$width-seam" }) : baseStyle({ size: 3, r: "full", bg: "line-control", border: { default: 0, forcedColors: "2px solid ink" } }))} />
              </span>
            )) : <span {...baseStyle({ text: "caption", color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}><bdi>{at + 1} of {slides.length}</bdi></span>}
          </div>
          <span role="status" {...hidden}>{`${at + 1} of ${slides.length}`}</span>
          <IconButton label="Previous" tooltip={false} disabled={ends.start} onClick={() => go(at - 1)}><StartIcon /></IconButton>
          <IconButton label="Next" tooltip={false} disabled={ends.end} onClick={() => go(at + 1)}><EndIcon /></IconButton>
        </div>
      )}
    </section>
  );
}
