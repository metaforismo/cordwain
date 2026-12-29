import { createElement, useState, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { headingKeys, useDisclosure } from "../logic/disclosure";
import { DownIcon } from "./icons";
import { focusRing } from "./look";

/** The row that opens, and what is in it. */
const rows = baseStyle({ display: "grid", transition: "grid-template-rows, opacity", duration: "slow", ease: "out" });

export interface CollapsibleProps extends Classes {
  /** What the button says, open or closed. */
  readonly label: ReactNode;
  readonly children: ReactNode;
  /** Without it the part keeps its own state. */
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** Open at first. */
  readonly startsOpen?: boolean;
  readonly disabled?: boolean;
}

/** More of something, behind a button. */
export function Collapsible({ label, children, open, onOpenChange, startsOpen = false, disabled, className, style }: CollapsibleProps) {
  const [own, setOwn] = useState(startsOpen);
  const isOpen = open ?? own;
  const more = useDisclosure({ open: isOpen, disabled, onOpenChange: (to) => { setOwn(to); onOpenChange?.(to); } });
  return (
    <div {...baseStyle({ minW: 0 }, { className, style })}>
      <button
        {...more.buttonProps}
        {...baseStyle(focusRing, { display: "inline-flex", alignItems: "center", gap: 6, maxW: "100%", minH: { default: 28, touch: 44 }, m: 0, ms: -6, px: 6, py: 3, border: 0, r: "sm", bg: "transparent", color: { default: "ink-secondary", hover: "ink", open: "ink" }, font: "inherit", text: "label", textAlign: "start", cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.45 } })}
      >
        <span {...baseStyle({ display: "grid", shrink: 0, rotate: isOpen ? "0deg" : { default: "-90deg", rtl: "90deg" }, transition: "rotate", duration: "base", ease: "out" })}><DownIcon /></span>
        <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}>{label}</span>
      </button>
      <div {...baseStyle(rows, { rows: isOpen ? "1fr" : "0fr", opacity: isOpen ? 1 : 0 })}>
        <div {...more.panelProps} {...baseStyle({ minH: 0, overflow: "clip" })}><div {...baseStyle({ pt: 6 })}>{children}</div></div>
      </div>
    </div>
  );
}

export interface AccordionItem {
  readonly id: string;
  readonly title: string;
  /** Beside the title: a number, a state. */
  readonly aside?: ReactNode;
  readonly content: ReactNode;
  readonly disabled?: boolean;
}
export interface AccordionProps extends Classes {
  readonly items: readonly AccordionItem[];
  /** The ids of what is open. Without it the part keeps its own state. */
  readonly open?: readonly string[];
  readonly onOpenChange?: (open: readonly string[]) => void;
  /** The ids of what is open at first. */
  readonly startsOpen?: readonly string[];
  /** Opening one closes the others. */
  readonly one?: boolean;
  /** Which heading the titles are in the page. Default 3. */
  readonly level?: 2 | 3 | 4 | 5;
}

/** Several parts under their titles, for who wants to read only some of them. */
export function Accordion({ items, open, onOpenChange, startsOpen = [], one = false, level = 3, className, style }: AccordionProps) {
  const [own, setOwn] = useState(startsOpen);
  const now = open ?? own;
  const set = (id: string, to: boolean) => {
    const next = to ? [...(one ? [] : now), id] : now.filter((x) => x !== id);
    setOwn(next);
    onOpenChange?.(next);
  };
  return (
    <div data-accordion="" onKeyDown={headingKeys} {...baseStyle({ minW: 0, borderB: "line" }, { className, style })}>
      {items.map((item) => <Item key={item.id} item={item} level={level} open={now.includes(item.id)} onOpenChange={(to) => set(item.id, to)} />)}
    </div>
  );
}

function Item({ item, level, open, onOpenChange }: { readonly item: AccordionItem; readonly level: number; readonly open: boolean; readonly onOpenChange: (open: boolean) => void }) {
  const more = useDisclosure({ open, onOpenChange, disabled: item.disabled });
  const heading = (
    <button
      {...more.buttonProps} data-heading="" data-group=""
      {...baseStyle(focusRing, { display: "flex", alignItems: "center", gap: 12, w: "100%", minH: { default: 48, touch: 54 }, m: 0, px: 0, py: 12, border: 0, r: "xs", bg: "transparent", color: "ink", font: "inherit", text: "strong", textAlign: "start", cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.45 }, outlineOffset: { focus: -1 } })}
    >
      <span {...baseStyle({ grow: 1, minW: 0, overflowWrap: "anywhere" })}>{item.title}</span>
      {item.aside && <span {...baseStyle({ shrink: 0, text: "caption", color: "ink-secondary" })}>{item.aside}</span>}
      <span {...baseStyle({ display: "grid", placeItems: "center", size: 24, shrink: 0, r: "xs", color: { default: "ink-tertiary", groupHover: "ink" }, bg: { default: "transparent", groupHover: "control" }, rotate: open ? "-180deg" : "0deg", transition: "rotate, background-color", duration: "slow", ease: "out" })}><DownIcon /></span>
    </button>
  );
  return (
    <div {...baseStyle({ borderT: "line" })}>
      {createElement(`h${level}`, { ...baseStyle({ m: 0 }) }, heading)}
      <div {...baseStyle(rows, { rows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 })}>
        {/* Many regions at once are no help, so this is one only while it is open. */}
        <div {...more.panelProps} role={open ? "region" : undefined} {...baseStyle({ minH: 0, overflow: "clip" })}>
          <div {...baseStyle({ pb: 18, pe: 36, text: "body", color: "ink-secondary", overflowWrap: "anywhere" })}>{item.content}</div>
        </div>
      </div>
    </div>
  );
}
