import { createElement, type HTMLAttributes, type ReactNode } from "react";
import { baseStyle } from "../style";
import { focusRing, titled } from "./look";

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly title?: ReactNode;
  /** Which heading the title is in the page. Default 3. */
  readonly level?: 2 | 3 | 4 | 5;
  readonly description?: ReactNode;
  /** Beside the title: a menu, a badge, one button. */
  readonly aside?: ReactNode;
  /** A picture or a chart that goes to the edges. */
  readonly media?: ReactNode;
  readonly footer?: ReactNode;
  readonly children?: ReactNode;
  /** Makes the whole card a link. */
  readonly href?: string;
  /** Chosen from several: a seam runs along its edge. */
  readonly selected?: boolean;
  /** Lies in the page instead of on it, for what matters less. */
  readonly sunk?: boolean;
}

/** One thing and what belongs to it, cut from a single piece. */
export function Card({ title, level = 3, description, aside, media, footer, children, href, selected = false, sunk = false, className, style, ...rest }: CardProps) {
  const linked = href !== undefined;
  return (
    <article
      {...rest}
      data-selected={selected || undefined}
      {...baseStyle(
        {
          position: "relative", display: "flex", flexDirection: "column", minW: 0, m: 0, r: "lg", bg: sunk ? "well" : "raised", color: "ink", border: "edge line", text: "body",
          "::after": { content: selected ? '""' : "none", position: "absolute", inset: 4, r: "calc($radius-lg - 5px)", border: "1.5px dashed thread", pointerEvents: "none" },
        },
        linked && {
          bg: { default: "raised", hover: "overlay" }, border: "edge line-strong", shadow: { default: "lip", hover: "0 2px 0 $line-strong", press: "none" }, translate: { default: "0 0", hover: { default: "0 -1px", reduced: "0 0" }, press: { default: "0 1px", reduced: "0 0" } },
          transition: "background-color, border-color, box-shadow, translate", duration: "fast", ease: "out",
        },
        { className, style },
      )}
    >
      {media && <div {...baseStyle({ overflow: "hidden", r: "calc($radius-lg - 1px) calc($radius-lg - 1px) 0 0", borderB: "line" })}>{media}</div>}
      {(title || description || aside) && (
        <header {...baseStyle({ display: "flex", alignItems: "flex-start", gap: 12, px: 20, pt: 18, pb: children || footer ? 0 : 18 })}>
          <div {...baseStyle({ grow: 1, minW: 0, display: "grid", gap: 3 })}>
            {title && createElement(`h${level}`, { ...titled }, linked ? (
              <a href={href} {...baseStyle(focusRing, { color: "inherit", textDecoration: "none", r: "xs", "::before": { content: '""', position: "absolute", inset: 0, r: "lg" } })}>{title}</a>
            ) : title)}
            {description && <div {...baseStyle({ color: "ink-secondary", textWrap: "pretty", overflowWrap: "anywhere" })}>{description}</div>}
          </div>
          {aside && <div {...baseStyle({ position: "relative", display: "flex", alignItems: "center", gap: 6, shrink: 0, minH: "$text-title-line" })}>{aside}</div>}
        </header>
      )}
      {children && <div {...baseStyle({ grow: 1, minW: 0, px: 20, py: 16 })}>{children}</div>}
      {footer && <footer {...baseStyle({ position: "relative", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, px: 20, py: 14, borderT: "line", mt: children ? 0 : 16 })}>{footer}</footer>}
    </article>
  );
}
