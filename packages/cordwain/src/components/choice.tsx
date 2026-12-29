import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useLatest } from "../logic/dom";
import { useDrag } from "../logic/drag";
import { useRoving } from "../logic/roving";
import { focusRing, hidden, nativeOver } from "./look";

export interface Choice<V extends string> {
  readonly value: V;
  readonly label: string;
  /** Shown instead of the label, which stays as the name. */
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
}

/** Moves a mark under the chosen item. Only the mark is written to, nothing renders. */
function useMark(index: number) {
  const group = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const put = useLatest((to: number) => {
    const item = group.current?.querySelectorAll<HTMLElement>("[data-item]")[to];
    const el = mark.current;
    if (!el) return;
    el.style.visibility = item ? "" : "hidden";
    if (!item) return;
    if (!placed.current) el.style.transition = "none";
    el.style.translate = `${item.offsetLeft}px`;
    el.style.width = `${item.offsetWidth}px`;
    if (!placed.current) {
      // Drawn once where it belongs, so it does not fly in from the corner.
      void el.offsetWidth;
      el.style.transition = "";
      placed.current = true;
    }
  });
  const current = useLatest(() => put(index));
  useLayoutEffect(current, [index, current]);
  useLayoutEffect(() => {
    if (!group.current) return undefined;
    const sizes = new ResizeObserver(() => {
      placed.current = false;
      current();
    });
    sizes.observe(group.current);
    // The places are from the left, so another writing direction moves them all.
    const direction = new MutationObserver(() => {
      placed.current = false;
      current();
    });
    direction.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => {
      sizes.disconnect();
      direction.disconnect();
    };
  }, [current]);
  return { group, mark, put };
}

export interface SegmentedProps<V extends string> extends Classes {
  readonly label: string;
  readonly options: readonly Choice<V>[];
  readonly value: V;
  readonly onChange: (value: V) => void;
  readonly size?: "sm" | "md";
  readonly disabled?: boolean;
}

/** A few choices side by side, one of them on. Press and slide to another one before letting go. */
export function Segmented<V extends string>({ label, options, value, onChange, size = "md", disabled = false, className, style }: SegmentedProps<V>) {
  const index = options.findIndex((o) => o.value === value);
  const { group, mark, put } = useMark(index);
  const over = useRef(index);
  const pick = (i: number) => {
    const option = options[i];
    if (option && !option.disabled && !disabled && option.value !== value) onChange(option.value);
  };
  const roving = useRoving({ count: options.length, isDisabled: (i) => disabled || (options[i]?.disabled ?? false), selected: index, onSelect: pick });
  const segmentAt = (x: number) => {
    const items = [...(group.current?.querySelectorAll<HTMLElement>("[data-item]") ?? [])];
    let best = -1;
    let distance = Infinity;
    items.forEach((el, i) => {
      const box = el.getBoundingClientRect();
      const d = x < box.left ? box.left - x : x > box.right ? x - box.right : 0;
      if (d < distance && !options[i]?.disabled) [best, distance] = [i, d];
    });
    return best;
  };
  const drag = useDrag({
    onStart: (e) => {
      if (disabled || !(e.target instanceof Element) || !e.target.closest("[data-item]")) return false;
      over.current = segmentAt(e.clientX);
      put(over.current);
      return true;
    },
    onMove: ({ event }) => {
      const next = segmentAt(event.clientX);
      if (next !== over.current) put((over.current = next));
    },
    onEnd: ({ cancelled }) => {
      if (cancelled) put(index);
      else {
        pick(over.current);
        group.current?.querySelectorAll<HTMLElement>("[data-item]")[over.current]?.focus({ preventScroll: true });
        // Whoever holds the value may have said no.
        requestAnimationFrame(() => put(options.findIndex((o) => o.value === latest())));
      }
    },
  });
  const latest = useLatest(() => value);
  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onPointerDown={drag.onPointerDown}
      {...baseStyle(
        { position: "relative", display: "inline-flex", isolation: "isolate", alignItems: "stretch", h: size === "sm" ? "sm" : "md", p: 2, r: "sm", bg: "well", border: "line", touchAction: "pan-y", opacity: disabled ? 0.5 : undefined, userSelect: "none" },
        { className, style },
      )}
    >
      <span ref={mark} aria-hidden="true" {...baseStyle({ position: "absolute", z: -1, left: 0, top: 2, bottom: 2, r: 4, bg: "overlay", shadow: "thumb", transition: "translate, width", duration: "slow", ease: "out", pointerEvents: "none" })} />
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          data-item=""
          aria-checked={i === index}
          aria-label={o.icon ? o.label : undefined}
          title={o.icon ? o.label : undefined}
          disabled={disabled || o.disabled}
          {...roving(i)}
          onClick={(e) => e.detail === 0 && pick(i)}
          {...baseStyle(focusRing, {
            display: "inline-flex", alignItems: "center", justifyContent: "center", grow: 1, gap: 5, px: size === "sm" ? 8 : 10, m: 0, border: 0, r: 4, bg: "transparent", font: "inherit", fontSize: 12, lineHeight: 16, fontWeight: 550, whiteSpace: "nowrap",
            color: { default: "ink-secondary", hover: "ink", checked: "ink" }, cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: disabled ? 1 : 0.45 }, outlineOffset: { focus: 0 },
          })}
        >
          {o.icon ?? o.label}
        </button>
      ))}
    </div>
  );
}

export interface TabItem<V extends string> extends Choice<V> {
  /** A number or a dot after the label. */
  readonly badge?: ReactNode;
  /** The panel. Only the one that is shown exists. */
  readonly content?: ReactNode;
}
export interface TabsProps<V extends string> extends Classes {
  readonly label: string;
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
    group.current?.querySelectorAll<HTMLElement>("[data-item]")[index]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index, group]);
  return (
    <>
      <div
        ref={group}
        role="tablist"
        aria-label={label}
        {...baseStyle({ position: "relative", display: "flex", h: { default: 36, touch: 44 }, shrink: 0, bg: "raised", borderB: "line", overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none" }, { className, style })}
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
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, grow: fill ? 1 : 0, shrink: 0, px: 12, m: 0, border: 0, bg: "transparent", font: "inherit", fontSize: 12, lineHeight: 16, fontWeight: 550, whiteSpace: "nowrap",
              color: { default: "ink-secondary", hover: "ink", selected: "ink" }, cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.45 }, outlineOffset: { focus: -4 }, r: 8,
            })}
          >
            {t.icon ?? t.label}
            {t.badge !== undefined && <span {...baseStyle({ color: "ink-tertiary", fontVariantNumeric: "tabular-nums" })}>{t.badge}</span>}
          </button>
        ))}
        <span ref={mark} aria-hidden="true" {...baseStyle({ position: "absolute", left: 0, bottom: 0, h: 2, bg: "accent", transition: "translate, width", duration: "slow", ease: "out", pointerEvents: "none" })} />
      </div>
      {current?.content !== undefined && (
        <div key={value} role="tabpanel" id={`${id}p`} aria-labelledby={`${id}t${index}`} tabIndex={0} {...baseStyle(focusRing, { minH: 0, outlineOffset: { focus: -2 } })}>
          {current.content}
        </div>
      )}
    </>
  );
}

export interface SliderProps extends Classes {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** Once, when the thumb is let go or the key comes up. */
  readonly onCommit?: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly disabled?: boolean;
  /** Words for the value: "50 %", "Large". Shown after the slider and read out. */
  readonly format?: (value: number) => string;
  /** Small marks on the track. */
  readonly marks?: readonly number[];
}

/** A value along a line. Underneath is the browser's own slider, so keys, touch and screen readers work as everywhere. */
export function Slider({ label, value, onChange, onCommit, min = 0, max = 100, step = 1, disabled = false, format, marks, className, style }: SliderProps) {
  const committed = useLatest((v: number) => onCommit?.(v));
  const at = (v: number) => (max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = input.current;
    // React's onChange is the browser's `input` event. The real `change` comes at the end.
    const done = () => el && committed(Number(el.value));
    el?.addEventListener("change", done);
    return () => el?.removeEventListener("change", done);
  }, [committed]);
  return (
    <div {...baseStyle({ display: "flex", alignItems: "center", gap: 10, w: "100%", minW: 0, opacity: disabled ? 0.5 : undefined }, { className, style })}>
      <span {...baseStyle({ position: "relative", grow: 1, minW: 40, h: { default: 24, touch: 44 }, display: "flex", alignItems: "center", "--ring": { default: "transparent", within: "$focus" } })}>
        <span {...baseStyle({ position: "absolute", insetX: 0, h: 4, r: "full", bg: "well", border: "line-control" })} />
        <span {...baseStyle({ position: "absolute", start: 0, w: `calc(8px + ${at(value)} * (100% - 16px))`, h: 4, r: "full", bg: "accent" })} />
        {marks?.map((m) => <span key={m} {...baseStyle({ position: "absolute", start: `calc(7px + ${at(m)} * (100% - 16px))`, top: "calc(50% + 8px)", w: 2, h: 4, r: 1, bg: m <= value ? "accent" : "line-control" })} />)}
        <span {...baseStyle({ position: "absolute", start: `calc(${at(value)} * (100% - 16px))`, size: 16, r: "full", bg: "overlay", border: "1.5px accent", shadow: "thumb", outline: "2px var(--ring)", outlineOffset: 2 })} />
        <input
          ref={input}
          type="range"
          aria-label={label}
          aria-valuetext={format?.(value)}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          {...baseStyle(nativeOver, { appearance: "auto", touchAction: "pan-y", cursor: { default: "default", disabled: "not-allowed" } })}
        />
      </span>
      {format && <output aria-hidden="true" {...baseStyle({ shrink: 0, minW: 36, textAlign: "end", fontSize: 12, color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}>{format(value)}</output>}
    </div>
  );
}

/** Text only for screen readers. */
export const Hidden = ({ children }: { readonly children: ReactNode }) => <span {...hidden}>{children}</span>;
