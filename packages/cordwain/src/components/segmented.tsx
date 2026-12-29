import { useRef, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useLatest } from "../logic/dom";
import { useDrag } from "../logic/drag";
import { useMark } from "../logic/mark";
import { useRoving } from "../logic/roving";
import { focusRing } from "./look";

export interface Choice<V extends string> {
  readonly value: V;
  readonly label: string;
  /** Shown instead of the label, which stays as the name. */
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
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
        { position: "relative", display: "inline-flex", isolation: "isolate", alignItems: "stretch", minH: size === "sm" ? "sm" : "md", p: 3, r: size === "sm" ? "sm" : "md", bg: "well", border: "edge transparent", shadow: "groove", maxW: "100%", touchAction: "pan-y", opacity: disabled ? 0.5 : undefined, userSelect: "none" },
        { className, style },
      )}
    >
      <span ref={mark} aria-hidden="true" {...baseStyle({ position: "absolute", z: -1, left: 0, top: 3, bottom: 3, r: size === "sm" ? "calc($radius-sm - 3px)" : "calc($radius-md - 3px)", bg: "overlay", border: "1px transparent", shadow: "thumb", transition: "translate, width", duration: "slow", ease: "out", pointerEvents: "none" })} />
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
            display: "inline-flex", alignItems: "center", justifyContent: "center", grow: 1, gap: 6, minW: 0, px: size === "sm" ? 9 : 13, py: 1, m: 0, border: 0, r: size === "sm" ? "calc($radius-sm - 3px)" : "calc($radius-md - 3px)", bg: "transparent", font: "inherit", text: "label", scale: { default: 1, press: { default: 0.97, reduced: 1 } }, transition: "color, scale", duration: "fast",
            color: { default: "ink-secondary", hover: "ink", checked: "ink" }, cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: disabled ? 1 : 0.45 }, outlineOffset: { focus: 0 },
          })}
        >
          {o.icon ?? <span {...baseStyle({ truncate: true })}>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

