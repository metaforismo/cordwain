import { useId, useLayoutEffect, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useMark } from "../logic/mark";
import { useRoving } from "../logic/roving";
import { focusRing, sewn } from "./look";
import type { Choice } from "./segmented";

export interface TabItem<V extends string> extends Choice<V> {
  /** A number or a dot after the label. */
  readonly badge?: ReactNode;
  /** The panel. Only the one that is shown exists. */
  readonly content?: ReactNode;
}
export interface TabsProps<V extends string> extends Classes {
  readonly label: string;
  /** The tabs, each with its panel in `content`. */
  readonly tabs: readonly TabItem<V>[];
  readonly value: V;
  readonly onChange: (value: V) => void;
  /** Tabs share the whole width. */
  readonly fill?: boolean;
}

/** Views that take turns in one place. */
export function Tabs<V extends string>({ label, tabs, value, onChange, fill = false, className, style }: TabsProps<V>) {
  const id = useId();
  const index = tabs.findIndex((t) => t.value === value);
  const current = tabs[index];
  const { group, mark } = useMark(index);
  const roving = useRoving({ count: tabs.length, isDisabled: (i) => tabs[i]?.disabled ?? false, selected: index, onSelect: (i) => tabs[i] && onChange(tabs[i].value) });
  useLayoutEffect(() => {
    const row = group.current;
    const tab = row?.querySelectorAll<HTMLElement>("[data-item]")[index];
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    // Only the row moves. `scrollIntoView` would also take the page along, to tabs that nobody asked for yet.
    const [r, t] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
    row.scrollLeft += Math.min(0, t.left - r.left) + Math.max(0, t.right - r.right);
  }, [index, group]);
  return (
    <>
      <div
        ref={group}
        role="tablist"
        aria-label={label}
        {...baseStyle({ position: "relative", display: "flex", minH: { default: 40, touch: 48 }, shrink: 0, gap: 22, shadow: "inset 0 calc($width-hairline * -1) 0 $line-strong", overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none" }, { className, style })}
      >
        {tabs.map((t, i) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`${id}t${i}`}
            data-item=""
            aria-selected={i === index}
            aria-controls={t.content !== undefined && i === index ? `${id}p` : undefined}
            aria-label={t.icon ? t.label : undefined}
            disabled={t.disabled}
            {...roving(i)}
            onClick={() => t.value !== value && onChange(t.value)}
            {...baseStyle(focusRing, {
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, grow: fill ? 1 : 0, shrink: 0, position: "relative", px: 0, m: 0, border: 0, "::before": { content: '""', position: "absolute", insetY: 0, insetX: -11 }, bg: "transparent", font: "inherit", text: "label", whiteSpace: "nowrap",
              color: { default: "ink-secondary", hover: "ink", selected: "ink" }, cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.45 }, outlineOffset: { focus: -7 }, r: "sm", transition: "color", duration: "fast",
            })}
          >
            {t.icon ?? t.label}
            {t.badge !== undefined && <span {...baseStyle({ color: "ink-tertiary", text: "caption", fontVariantNumeric: "tabular-nums" })}>{t.badge}</span>}
          </button>
        ))}
        <span ref={mark} aria-hidden="true" {...baseStyle(sewn, { position: "absolute", left: 0, bottom: 0, h: "$width-seam", transition: "translate, width", duration: "slow", ease: "out", pointerEvents: "none" })} />
      </div>
      {current?.content !== undefined && (
        <div key={value} role="tabpanel" id={`${id}p`} aria-labelledby={`${id}t${index}`} tabIndex={0} {...baseStyle(focusRing, { minH: 0, outlineOffset: { focus: -2 } })}>
          {current.content}
        </div>
      )}
    </>
  );
}

