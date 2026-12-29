import { createContext, use, useLayoutEffect, useRef, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { baseStyle, type Classes } from "../style";
import { joinRefs, useLatest } from "../logic/dom";
import { useField } from "./field-context";
import { well } from "./look";

export const inputLook = baseStyle(well, {
  w: "100%", minW: 0, h: "md", m: 0, px: 11, opacity: { disabled: 0.5 }, cursor: { disabled: "not-allowed" }, appearance: "none",
  "::placeholder": { color: "ink-tertiary", opacity: 1 },
});
/** Can be read and copied, not changed: no groove, no line to write on. */
const fixed = baseStyle({ bg: "transparent", shadow: "none", border: { default: "edge line-strong", hover: "edge line-strong", focus: "edge focus" } });
/** Inside a group the group is the box. */
const bare = baseStyle({
  grow: 1, minW: 0, w: "100%", h: "100%", m: 0, px: 0, py: 0, border: 0, bg: "transparent", color: "ink", font: "inherit", text: "input", outline: "none", appearance: "none", cursor: { disabled: "not-allowed" },
  "::placeholder": { color: "ink-tertiary", opacity: 1 },
});
const Grouped = createContext(false);

type Value = { readonly value: string; readonly onChange: (value: string) => void };
type Omitted = "value" | "onChange" | "className" | "style" | "children";
export type InputProps = Value & Classes & { readonly ref?: Ref<HTMLInputElement> | undefined } & Omit<InputHTMLAttributes<HTMLInputElement>, Omitted>;

/** The line people write on, without a label. Inside a `Field` it takes its name and its state from there. */
export function Input({ value, onChange, className, style, ...rest }: InputProps) {
  const field = useField(rest);
  const grouped = use(Grouped);
  return (
    <input
      type="text"
      dir={/^(email|url|tel)$/.test(rest.type ?? "") ? "ltr" : undefined}
      {...rest}
      {...field}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      {...baseStyle(grouped ? bare : inputLook, !grouped && rest.readOnly && fixed, { className, style })}
    />
  );
}

export type AreaProps = Value & Classes & { readonly ref?: Ref<HTMLTextAreaElement> | undefined; /** Grows with the text up to this many lines, then it scrolls. */ readonly maxRows?: number } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, Omitted>;

/** Several lines. As tall as what is written in it. */
export function Area({ value, onChange, rows = 3, maxRows = 12, ref, className, style, ...rest }: AreaProps) {
  const field = useField(rest);
  const area = useRef<HTMLTextAreaElement>(null);
  const fit = useLatest(() => {
    const el = area.current;
    if (!el) return;
    const look = getComputedStyle(el);
    const line = parseFloat(look.lineHeight);
    const frame = parseFloat(look.paddingTop) + parseFloat(look.paddingBottom);
    const edge = el.offsetHeight - el.clientHeight;
    el.style.height = "0";
    const text = Math.max(rows * line, Math.min(maxRows * line, el.scrollHeight - frame));
    el.style.height = `${Math.ceil(text + frame + edge)}px`;
    el.style.overflowY = el.scrollHeight - frame > maxRows * line + 1 ? "auto" : "hidden";
  });
  useLayoutEffect(fit, [value, rows, maxRows, fit]);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return undefined;
    // Another width breaks the lines elsewhere.
    let width = el.offsetWidth;
    const sizes = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      fit();
    });
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [fit]);
  return <textarea rows={rows} {...rest} {...field} ref={joinRefs(area, ref)} value={value} onChange={(e) => onChange(e.target.value)} {...baseStyle(inputLook, { h: "auto", minH: "md", py: 7, display: "block", resize: "none" }, rest.readOnly && fixed, { className, style })} />;
}

export interface InputGroupProps extends Classes {
  /** Before the text: an icon, "https://", a small select. */
  readonly start?: ReactNode;
  /** After it: a unit, a button. */
  readonly end?: ReactNode;
  readonly children: ReactNode;
  readonly disabled?: boolean;
  /** Marks it as wrong. A `Field` with an error does this by itself. */
  readonly invalid?: boolean;
}

/** One box around a field and what belongs to it. A press beside the text goes to the field. */
export function InputGroup({ start, end, children, disabled = false, invalid, className, style }: InputGroupProps) {
  const field = useField({});
  const side = baseStyle({ display: "flex", alignItems: "center", gap: 4, shrink: 0, color: "ink-tertiary", text: "input", whiteSpace: "nowrap", userSelect: "none" });
  return (
    <div
      role="presentation"
      aria-invalid={invalid ?? field["aria-invalid"]}
      onPointerDown={(e) => {
        const el = e.target as HTMLElement;
        if (el.closest("button,a,input,textarea,select,[tabindex]")) return;
        e.preventDefault();
        e.currentTarget.querySelector<HTMLElement>("input,textarea")?.focus();
      }}
      {...baseStyle(well, { display: "flex", alignItems: "center", gap: 8, minW: 0, w: "100%", h: "md", ps: 11, pe: end === undefined || typeof end === "string" ? 11 : 4, cursor: disabled ? "not-allowed" : "text", opacity: disabled ? 0.5 : undefined }, { className, style })}
    >
      {start !== undefined && <span dir="auto" {...side}>{start}</span>}
      <Grouped value>{children}</Grouped>
      {end !== undefined && <span dir="auto" {...side}>{end}</span>}
    </div>
  );
}
