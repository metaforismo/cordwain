import { useId, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { checkBox, checkLine, checkOff } from "./checkbox";
import { useField } from "./field-context";
import { nativeOver } from "./look";

export interface RadioOption<V extends string> {
  readonly value: V;
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  /** At the end of a card: a price, a time. */
  readonly aside?: ReactNode;
  readonly disabled?: boolean;
}
export interface RadioGroupProps<V extends string> extends Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly options: readonly RadioOption<V>[];
  readonly value: V | null;
  readonly onChange: (value: V) => void;
  readonly disabled?: boolean;
  /** Sends the value with a form. */
  readonly name?: string;
  /** Under each other, side by side while there is room, or each one in a box of its own. */
  readonly layout?: "list" | "line" | "cards";
}

const LAYOUT = {
  list: baseStyle({ display: "grid", gap: { default: 6, touch: 0 }, justifyItems: "start" }),
  line: baseStyle({ display: "flex", flexWrap: "wrap", gapX: 20, gapY: { default: 6, touch: 0 } }),
  cards: baseStyle({ display: "grid", gap: 8 }),
};
const card = baseStyle({ display: "flex", w: "100%", gap: 12, ps: 14, pe: 16, py: 11, r: "lg", border: "edge line-strong", bg: { default: "overlay", hover: "raised" }, shadow: "lip", transition: "background-color, border-color", duration: "fast" });

/** The same seam as around a chosen `Card`. */
const chosen = baseStyle({ border: "edge accent-ink", bg: "overlay", "::after": { content: '""', position: "absolute", inset: 3, r: "calc($radius-lg - 4px)", border: "1.5px dashed thread", pointerEvents: "none" } });

/** One of a few, all of them in sight. The browser's own radio buttons, so the arrow keys and forms work as everywhere. */
export function RadioGroup<V extends string>({ label, options, value, onChange, disabled = false, name, layout = "list", className, style }: RadioGroupProps<V>) {
  const auto = useId();
  const { "aria-required": required, ...field } = useField({ "aria-label": label });
  return (
    <div role="radiogroup" {...field} aria-required={required} aria-label={label} {...baseStyle(LAYOUT[layout], { className, style })}>
      {options.map((o) => {
        const on = o.value === value;
        const off = disabled || o.disabled;
        return (
          <label key={o.value} data-group="" {...baseStyle(checkLine, layout === "cards" && card, layout === "cards" && on && chosen, off && checkOff)}>
            <span {...baseStyle(checkBox, { r: "full", border: on ? "edge accent" : field["aria-invalid"] ? "edge danger" : "edge line-control", bg: on ? "accent" : { default: "overlay", groupHover: "control" }, shadow: on ? "lip" : "groove", scale: { press: 0.9 } })}>
              <input type="radio" name={name ?? auto} value={o.value} checked={on} disabled={off} onChange={() => onChange(o.value)} {...nativeOver} />
              <span {...baseStyle({ size: "38%", r: "full", bg: on ? "on-accent" : "transparent", scale: on ? 1 : 0.4, transition: "scale", duration: "base", ease: "spring", pointerEvents: "none" })} />
            </span>
            <span {...baseStyle({ grow: 1, minW: 0, overflowWrap: "anywhere" })}>
              {o.label}
              {o.hint && <span {...baseStyle({ display: "block", text: "caption", color: "ink-secondary", mt: 1 })}>{o.hint}</span>}
            </span>
            {o.aside !== undefined && <span {...baseStyle({ shrink: 0, color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}>{o.aside}</span>}
          </label>
        );
      })}
    </div>
  );
}
