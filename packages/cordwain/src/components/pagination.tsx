import type { MouseEvent, ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { EndIcon, StartIcon } from "./icons";
import { Anchor } from "./link";
import { focusRing, sewn } from "./look";

export interface PaginationProps extends Classes {
  readonly label?: string;
  /** From 1. */
  readonly page: number;
  /** How many pages there are. */
  readonly count: number;
  readonly onChange?: (page: number) => void;
  /** Makes the pages real links, which can be opened beside this one. */
  readonly hrefFor?: (page: number) => string;
}

/** Always the same number of places, so that nothing moves away under the pointer. 0 is a gap. */
export function pagesOf(page: number, count: number): readonly number[] {
  if (count <= 7) return Array.from({ length: Math.max(0, count) }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 0, count];
  if (page >= count - 3) return [1, 0, count - 4, count - 3, count - 2, count - 1, count];
  return [1, 0, page - 1, page, page + 1, 0, count];
}

const box = baseStyle(focusRing, {
  position: "relative", display: "grid", placeItems: "center", minW: "md", h: "md", px: 6, py: 0, m: 0, border: 0, r: "md", bg: { default: "transparent", hover: "control", press: "control-hover" }, color: { default: "ink-secondary", hover: "ink", selected: "ink", disabled: "ink-tertiary" },
  font: "inherit", text: "label", textDecoration: "none", fontVariantNumeric: "tabular-nums", cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.5 }, transition: "background-color, color", duration: "fast",
});

/** Pages of something long. In a narrow place it says where it is and keeps the two arrows. */
export function Pagination({ label = "Pages", page, count, onChange, hrefFor, className, style }: PaginationProps) {
  if (count < 1) return null;
  const at = Math.max(1, Math.min(count, page));
  const go = (to: number, name: string, children: ReactNode, off = false) => {
    const press = (e: MouseEvent) => {
      // With a key held down the browser opens the link elsewhere.
      if (!onChange || (hrefFor && (e.metaKey || e.ctrlKey || e.shiftKey))) return;
      e.preventDefault();
      onChange(to);
    };
    const props = { "aria-label": name, "aria-current": to === at && !off ? ("page" as const) : undefined, ...box };
    return hrefFor && !off ? <Anchor href={hrefFor(to)} onClick={press} {...props}>{children}</Anchor> : <button type="button" disabled={off} onClick={press} {...props}>{children}</button>;
  };
  return (
    <nav aria-label={label} {...baseStyle({ container: true, w: "100%", minW: 0 }, { className, style })}>
      <ul {...baseStyle({ display: "flex", alignItems: "center", justifyContent: "center", gap: 2, m: 0, p: 0, listStyle: "none" })}>
        <li>{go(at - 1, "Page before", <StartIcon />, at === 1)}</li>
        <li {...baseStyle({ display: { default: "block", "@>=420": "none" }, px: 10, text: "label", color: "ink", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" })}><bdi>{at} of {count}</bdi></li>
        {pagesOf(at, count).map((n, i) => (
          <li key={i} {...baseStyle({ display: { default: "none", "@>=420": "block" } })}>
            {n === 0 ? <span aria-hidden="true" {...baseStyle({ display: "grid", placeItems: "center", minW: "md", h: "md", color: "ink-tertiary" })}>…</span> : go(n, `Page ${n}`, (
              <>
                {n}
                {n === at && <span {...baseStyle(sewn, { position: "absolute", bottom: 4, w: 15, h: "$width-seam" })} />}
              </>
            ))}
          </li>
        ))}
        <li>{go(at + 1, "Next page", <EndIcon />, at === count)}</li>
      </ul>
    </nav>
  );
}
