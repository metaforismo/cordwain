import type { InputHTMLAttributes, ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useField } from "./field-context";
import { nativeOver } from "./look";

type NativeBox = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "checked" | "type" | "size" | "className" | "style" | "children">;
export interface CheckProps extends NativeBox, Classes {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  /** Text beside it, part of what can be pressed. */
  readonly children?: ReactNode;
  /** A second, quieter line under the text. */
  readonly hint?: ReactNode;
}

export const checkLine = baseStyle({ display: "inline-flex", alignItems: "flex-start", gap: 10, minH: "hit", py: { default: 2, touch: 10 }, text: "body", cursor: "pointer", position: "relative", minW: 0, maxW: "100%" });
/** A label has no state of its own. */
export const checkOff = baseStyle({ cursor: "not-allowed", opacity: 0.5 });
export const checkBox = baseStyle({
  position: "relative", display: "grid", placeItems: "center", size: "box", shrink: 0, my: "calc(($text-body-line - $control-box) / 2)", outline: { default: "none", within: "ring focus" }, outlineOffset: 2,
  transition: "background-color, border-color, box-shadow, scale", duration: "fast", ease: "out",
});
const hintLook = baseStyle({ display: "block", text: "caption", color: "ink-tertiary", mt: 1 });

/** On or off, or for some of them: `mixed`. */
export function Checkbox({ checked, onChange, mixed = false, children, hint, className, style, ...rest }: CheckProps & { /** On for some of what it stands for. */ readonly mixed?: boolean }) {
  const field = useField(rest);
  const on = checked || mixed;
  const invalid = field["aria-invalid"] ?? rest["aria-invalid"];
  return (
    <label data-group="" {...baseStyle(checkLine, rest.disabled && checkOff, { className, style })}>
      <span {...baseStyle(checkBox, { r: "min($radius-sm, calc($control-box * .28))", border: on ? "edge accent" : invalid ? "edge danger" : "edge line-control", bg: on ? "accent" : { default: "overlay", groupHover: "control" }, shadow: on ? "lip" : "groove", color: on ? "on-accent" : "ink", scale: { press: 0.9 } })}>
        <input
          type="checkbox"
          {...rest}
          {...(children === undefined ? field : { id: rest.id, "aria-describedby": field["aria-describedby"], "aria-invalid": field["aria-invalid"] })}
          ref={(el) => {
            // Only a property, there is no attribute for it.
            if (el) el.indeterminate = mixed;
          }}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          {...nativeOver}
        />
        {/* The mark is drawn in one pull, like the thread. */}
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden="true" {...baseStyle({ size: "86%", pointerEvents: "none", strokeDasharray: "18", strokeDashoffset: on ? 0 : 18, visibility: { default: on ? "visible" : "hidden" }, transition: "stroke-dashoffset", duration: { default: "base", reduced: "press" }, ease: "out" })}>
          <path d={mixed ? "M4 8h8" : "M3.4 8.5l3.1 3.1 6.1-6.7"} />
        </svg>
      </span>
      {children !== undefined && (
        <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}>
          {children}
          {hint && <span {...hintLook}>{hint}</span>}
        </span>
      )}
    </label>
  );
}
