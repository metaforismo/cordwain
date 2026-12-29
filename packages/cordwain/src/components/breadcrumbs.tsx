import { useRef, useState } from "react";
import { baseStyle, type Classes } from "../style";
import { EndIcon } from "./icons";
import { Link } from "./link";
import { focusRing } from "./look";

export interface Crumb {
  readonly label: string;
  readonly href?: string;
}
export interface BreadcrumbsProps extends Classes {
  readonly label?: string;
  /** From the top down. The last one is this page. */
  readonly items: readonly Crumb[];
  /** With more than this many, the ones in the middle wait behind a button. */
  readonly max?: number;
}

/** Where this page is, and the way back up. */
export function Breadcrumbs({ label = "Breadcrumbs", items, max = 5, className, style }: BreadcrumbsProps) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const cut = !all && items.length > Math.max(3, max);
  const shown: readonly (Crumb | null)[] = cut ? [items[0]!, null, ...items.slice(-2)] : items;
  return (
    <nav aria-label={label} {...baseStyle({ minW: 0 }, { className, style })}>
      <ol ref={list} {...baseStyle({ display: "flex", flexWrap: "wrap", alignItems: "center", gapX: 6, gapY: 4, m: 0, p: 0, listStyle: "none", text: "body" })}>
        {shown.map((c, i) => (
          <li key={i} {...baseStyle({ display: "flex", alignItems: "center", gap: 6, minW: 0, maxW: 260 })}>
            {i > 0 && <span {...baseStyle({ color: "ink-tertiary" })}><EndIcon size={12} /></span>}
            {c === null ? (
              <button
                type="button"
                aria-label={`Show ${items.length - 3} more`}
                onClick={() => {
                  setAll(true);
                  // The button is gone, so the focus goes to the first one it was hiding.
                  requestAnimationFrame(() => list.current?.querySelectorAll<HTMLElement>("li")[1]?.querySelector<HTMLElement>("a")?.focus());
                }}
                {...baseStyle(focusRing, { h: { default: 24, touch: 44 }, px: 6, py: 0, m: 0, border: 0, r: "xs", bg: { default: "control", hover: "control-hover" }, color: "ink-secondary", font: "inherit", cursor: "pointer" })}
              >
                …
              </button>
            ) : i === shown.length - 1 ? (
              <span aria-current="page" {...baseStyle({ text: "label", color: "ink", truncate: true })} title={c.label}>{c.label}</span>
            ) : c.href === undefined ? (
              <span {...baseStyle({ color: "ink-tertiary", truncate: true })}>{c.label}</span>
            ) : (
              <Link quiet href={c.href} title={c.label} {...baseStyle({ truncate: true, py: { default: 2, touch: 11 } })}>{c.label}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
