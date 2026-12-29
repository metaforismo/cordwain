import { useRef, useState } from "react";
import { baseStyle, type Classes } from "../style";
import { useField } from "./field-context";
import { sewn, well } from "./look";

export interface InputOTPProps extends Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Once, when the last place is filled. */
  readonly onComplete?: (value: string) => void;
  /** How many places. */
  readonly length?: number;
  /** A gap after this many places. */
  readonly every?: number;
  /** Letters as well as digits. They become capitals. */
  readonly letters?: boolean;
  readonly disabled?: boolean;
  readonly name?: string;
}

/**
 * A code of a few places. It is one field with places drawn under it, so pasting, the code from a message, and a screen
 * reader all find one field and not six.
 */
export function InputOTP({ label, value, onChange, onComplete, length = 6, every = 3, letters = false, disabled = false, name, className, style }: InputOTPProps) {
  const field = useField({ "aria-label": label });
  const [here, setHere] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const places = [...value];
  const end = () => input.current?.setSelectionRange(value.length, value.length);
  return (
    <span dir="ltr" {...baseStyle({ position: "relative", display: "inline-flex", gap: 6, maxW: "100%", opacity: disabled ? 0.5 : undefined }, { className, style })}>
      {Array.from({ length }, (_, i) => {
        const letter = places[i];
        const next = here && i === Math.min(places.length, length - 1);
        return (
          <span key={i} aria-hidden="true" {...baseStyle(well, { position: "relative", display: "grid", placeItems: "center", grow: 1, w: { default: 38, touch: 44 }, minW: 22, h: { default: 44, touch: 52 }, font: "display", text: "title", ms: every && i && i % every === 0 ? 10 : 0, border: field["aria-invalid"] ? "edge danger" : next ? "edge focus" : "edge line-control", outline: next ? "1px focus" : "none" })}>
            {letter ?? (next ? <span {...baseStyle({ w: 1.5, h: 20, bg: "ink", animation: { default: "pulse 1.1s steps(2, jump-none) infinite", reduced: "none" } })} /> : <span {...baseStyle({ size: 4, r: "full", bg: "line-control" })} />)}
            {letter && <span {...baseStyle(sewn, { position: "absolute", bottom: 5, w: 15, h: "$width-seam" })} />}
          </span>
        );
      })}
      <input
        ref={input}
        {...field}
        aria-label={label}
        name={name}
        type="text"
        inputMode={letters ? "text" : "numeric"}
        autoComplete="one-time-code"
        autoCapitalize={letters ? "characters" : "off"}
        spellCheck={false}
        disabled={disabled}
        value={value}
        onFocus={() => (setHere(true), end())}
        onBlur={() => setHere(false)}
        // What is written is always at its end, as the places show it.
        onSelect={end}
        onChange={(e) => {
          const next = e.target.value.toUpperCase().replace(letters ? /[^A-Z\d]/g : /\D/g, "").slice(0, length);
          if (next === value) return;
          onChange(next);
          if (next.length === length) onComplete?.(next);
        }}
        {...baseStyle({ position: "absolute", inset: 0, size: "100%", m: 0, p: 0, border: 0, bg: "transparent", color: "transparent", caretColor: "transparent", fontSize: 16, letterSpacing: "1em", outline: "none", opacity: 0, cursor: { default: "text", disabled: "not-allowed" } })}
      />
    </span>
  );
}
