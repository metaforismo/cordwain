import { useRef, useState, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { usePanel } from "../logic/overlay";
import { DownIcon } from "./icons";
import { Anchor } from "./link";
import { focusRing, panel, sewn, sewnDown } from "./look";

export interface NavigationItem {
  readonly label: string;
  readonly href?: string;
  readonly icon?: ReactNode;
  /** This page. */
  readonly current?: boolean;
  /** At the end of the line: a number. */
  readonly badge?: ReactNode;
  /** Pages under it, each with a line about it. */
  readonly items?: readonly { readonly label: string; readonly href: string; readonly hint?: string; readonly icon?: ReactNode; readonly current?: boolean }[];
}
export interface NavigationMenuProps extends Classes {
  readonly label: string;
  readonly items: readonly NavigationItem[];
  /** Along the top, or down the side. */
  readonly side?: boolean;
}

const top = baseStyle(focusRing, {
  position: "relative", display: "inline-flex", alignItems: "center", gap: 6, h: { default: 40, touch: 48 }, px: 2, py: 0, m: 0, border: 0, r: "sm", bg: "transparent", color: { default: "ink-secondary", hover: "ink", open: "ink", selected: "ink" }, font: "inherit", text: "label", textDecoration: "none", whiteSpace: "nowrap", cursor: "pointer",
  "::before": { content: '""', position: "absolute", insetY: 0, insetX: -10 }, outlineOffset: { focus: -5 }, transition: "color", duration: "fast",
});
const line = baseStyle(focusRing, {
  position: "relative", display: "flex", alignItems: "center", gap: 10, w: "100%", minH: { default: 34, touch: 44 }, ps: 12, pe: 10, py: 4, m: 0, border: 0, r: "md", bg: { default: "transparent", hover: "control", selected: "control" }, color: { default: "ink-secondary", hover: "ink", selected: "ink" }, font: "inherit", text: "label", fontWeight: { default: 500, selected: 600 }, textAlign: "start", textDecoration: "none", cursor: "pointer",
  outlineOffset: { focus: -2 }, transition: "background-color, color", duration: "fast",
});

/** The pages of a site or an app. The seam is where this page is. */
export function NavigationMenu({ label, items, side = false, className, style }: NavigationMenuProps) {
  return (
    <nav aria-label={label} {...baseStyle({ minW: 0 }, { className, style })}>
      <ul {...(side ? baseStyle({ display: "grid", gap: 2, m: 0, p: 0, listStyle: "none" }) : baseStyle({ display: "flex", flexWrap: "wrap", gapX: 22, m: 0, p: 0, listStyle: "none" }))}>
        {items.map((item) => <li key={item.label} {...baseStyle({ minW: 0 })}>{!item.items ? <Page item={item} side={side} /> : side ? <Branch item={item} /> : <Drop item={item} />}</li>)}
      </ul>
    </nav>
  );
}

function Page({ item, side }: { readonly item: Omit<NavigationItem, "items">; readonly side: boolean }) {
  return (
    <Anchor href={item.href ?? ""} aria-current={item.current ? "page" : undefined} {...(side ? line : top)}>
      {item.current && <span aria-hidden="true" {...(side ? baseStyle(sewnDown, { position: "absolute", start: 3, insetY: 7, w: "$width-seam" }) : baseStyle(sewn, { position: "absolute", insetX: 0, bottom: 0, h: "$width-seam" }))} />}
      {item.icon}
      <span {...baseStyle(side && { grow: 1 }, { truncate: true })}>{item.label}</span>
      {item.badge !== undefined && <span {...baseStyle({ text: "caption", color: "ink-tertiary", fontVariantNumeric: "tabular-nums" })}>{item.badge}</span>}
    </Anchor>
  );
}

/** Its pages, folded away under it. Open from the start when this page is one of them. */
function Branch({ item }: { readonly item: NavigationItem }) {
  const [open, setOpen] = useState(item.items!.some((i) => i.current));
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} {...line}>
        {item.icon}
        <span {...baseStyle({ grow: 1, truncate: true })}>{item.label}</span>
        <span {...baseStyle({ color: "ink-tertiary", rotate: open ? "180deg" : "0deg", transition: "rotate", duration: "base", ease: "out" })}><DownIcon /></span>
      </button>
      {open && <ul {...baseStyle({ display: "grid", gap: 2, m: 0, p: 0, ps: item.icon ? 26 : 12, pt: 2, listStyle: "none" })}>{item.items!.map((i) => <li key={i.label}><Page item={{ label: i.label, href: i.href, ...(i.current && { current: true }) }} side /></li>)}</ul>}
    </>
  );
}

/** Its pages in a panel below it. A button that opens it, and then ordinary links for Tab: this is not a menu of commands. */
function Drop({ item }: { readonly item: NavigationItem }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const box = usePanel({
    open, anchor: button, placement: { gap: 6 }, outside: "through",
    onClose: (reason) => {
      setOpen(false);
      if (reason === "escape") button.current?.focus({ preventScroll: true });
    },
  });
  const inside = item.items!.some((i) => i.current);
  return (
    <div onBlur={(e) => e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button ref={button} type="button" aria-expanded={open} data-selected={inside || undefined} onClick={() => setOpen(!open)} {...top}>
        {inside && <span aria-hidden="true" {...baseStyle(sewn, { position: "absolute", insetX: 0, bottom: 0, h: "$width-seam" })} />}
        {item.icon}
        {item.label}
        <span {...baseStyle({ color: "ink-tertiary", rotate: open ? "180deg" : "0deg", transition: "rotate", duration: "base", ease: "out" })}><DownIcon size={12} /></span>
      </button>
      {box.mounted && (
        <div {...box.props} {...baseStyle(panel, { p: 8, r: "lg", maxW: "min(560px, calc(100vw - 16px))" })}>
          <ul {...baseStyle({ display: "grid", columns: { default: 1, md: item.items!.length > 3 ? 2 : 1 }, gap: 2, m: 0, p: 0, listStyle: "none" })}>
            {item.items!.map((i) => (
              <li key={i.label}>
                <Anchor href={i.href} aria-current={i.current ? "page" : undefined} onClick={() => setOpen(false)} {...baseStyle(focusRing, { display: "flex", gap: 12, p: 10, r: "md", color: "ink", textDecoration: "none", bg: { default: "transparent", hover: "control", selected: "control" }, outlineOffset: { focus: -2 } })}>
                  {i.icon && <span {...baseStyle({ color: "accent-ink", mt: 2 })}>{i.icon}</span>}
                  <span {...baseStyle({ minW: 0 })}>
                    <span {...baseStyle({ display: "block", text: "label" })}>{i.label}</span>
                    {i.hint && <span {...baseStyle({ display: "block", text: "caption", color: "ink-secondary", mt: 1, textWrap: "pretty" })}>{i.hint}</span>}
                  </span>
                </Anchor>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
