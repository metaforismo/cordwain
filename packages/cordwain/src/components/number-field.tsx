import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useNumber, type NumberOptions } from "../logic/number";
import { useField } from "./field-context";
import { well } from "./look";

export interface NumberFieldProps extends NumberOptions, Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly id?: string;
  /** Sends the value with a form. */
  readonly name?: string;
  /** A short mark at the start, "W" or an icon. Drag it to change the number. */
  readonly mark?: ReactNode;
}

/** A number to type, step or drag. */
export function NumberField({ label, id, name, mark, className, style, ...options }: NumberFieldProps) {
  const number = useNumber(options);
  const field = useField({ id, "aria-label": label });
  const { unit, disabled } = options;
  return (
    <div {...baseStyle(well, { position: "relative", display: "inline-flex", alignItems: "center", w: "100%", minW: 0, h: "md", opacity: disabled ? 0.5 : undefined }, { className, style })}>
      <span
        {...number.handleProps}
        title={disabled ? undefined : "Drag to change. Shift is faster, Alt is finer."}
        {...baseStyle({ display: "grid", placeItems: "center", alignSelf: "stretch", minW: { default: 28, touch: 44 }, ps: 8, pe: 4, color: { default: "ink-tertiary", hover: "accent-ink" }, text: "caption", userSelect: "none", cursor: disabled ? "not-allowed" : "ew-resize", touchAction: "pan-y" })}
      >
        {mark ?? <DragMark />}
      </span>
      <input
        {...number.inputProps}
        {...field}
        aria-label={label}
        {...baseStyle({ grow: 1, w: "100%", minW: 0, h: "100%", ps: 2, pe: unit ? 2 : 10, m: 0, border: 0, bg: "transparent", color: "ink", outline: "none", font: "inherit", text: "input", fontVariantNumeric: "tabular-nums", cursor: { disabled: "not-allowed" }, "::placeholder": { color: "ink-tertiary", opacity: 1 } })}
      />
      {unit && options.value !== null && <span aria-hidden="true" {...baseStyle({ pe: 10, color: "ink-tertiary", text: "caption", userSelect: "none", pointerEvents: "none" })}>{unit}</span>}
      {name && <input type="hidden" name={name} value={options.value ?? ""} />}
    </div>
  );
}

const DragMark = () => (
  <svg width={12} height={12} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden="true">
    <path d="M4 3L1.5 6 4 9M8 3l2.5 3L8 9" />
  </svg>
);
