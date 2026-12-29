import { createContext, use, useId, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { baseStyle, type Classes } from "../style";
import { useNumber, type NumberOptions } from "../logic/number";
import { nativeOver } from "./look";
import { CheckIcon, MinusIcon, WarnIcon } from "./icons";

/** What a field tells the control inside it. */
interface FieldContext {
  readonly id: string;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  readonly labelId: string;
}
const Context = createContext<FieldContext | null>(null);

/** Name, description and state for a control inside a `Field`. What the control says itself comes first. */
export function useField(own: { readonly id?: string | undefined; readonly "aria-label"?: string | undefined; readonly "aria-describedby"?: string | undefined }) {
  const field = use(Context);
  return {
    id: own.id ?? field?.id,
    "aria-labelledby": own["aria-label"] === undefined ? field?.labelId : undefined,
    "aria-describedby": own["aria-describedby"] ?? field?.describedBy,
    "aria-invalid": field?.invalid || undefined,
  };
}

export const inputLook = baseStyle({
  w: "100%", minW: 0, h: "md", m: 0, px: 8, border: { default: "line-control", focus: "focus", invalid: "danger" }, r: "sm", bg: "overlay", color: "ink",
  font: "inherit", text: "input", outline: { default: "none", focus: "1px focus", invalid: { focus: "1px danger" } }, opacity: { disabled: 0.5 }, cursor: { disabled: "not-allowed" },
  "::placeholder": { color: "ink-tertiary", opacity: 1 },
});

interface FieldBase extends Classes {
  readonly label: string;
  /** For a label the layout already gives in another way. */
  readonly hideLabel?: boolean;
  readonly hint?: ReactNode;
  /** What is wrong and how to fix it. Read out when it appears. */
  readonly error?: string | null | undefined;
}
type Value = { readonly value: string; readonly onChange: (value: string) => void };
type Omitted = "value" | "onChange" | "className" | "style" | "children";
export type FieldProps = FieldBase &
  (
    | { /** Any control of the kit. */ readonly children: ReactNode; readonly multiline?: undefined }
    | (Value & { readonly children?: undefined; readonly multiline?: false; readonly ref?: Ref<HTMLInputElement> } & Omit<InputHTMLAttributes<HTMLInputElement>, Omitted>)
    | (Value & { readonly children?: undefined; readonly multiline: true; readonly ref?: Ref<HTMLTextAreaElement> } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, Omitted>)
  );

/** A label, a control, and what there is to say about it. Without children it is a text field. */
export function Field({ label, hideLabel = false, hint, error, className, style, ...rest }: FieldProps) {
  const auto = useId();
  const own = "id" in rest && rest.id ? rest.id : auto;
  const note = error ? `${own}e` : hint ? `${own}h` : undefined;
  const context: FieldContext = { id: own, describedBy: note, invalid: Boolean(error), labelId: `${own}l` };
  return (
    <div {...baseStyle({ display: "grid", gap: 4, alignContent: "start", minW: 0 }, { className, style })}>
      <label
        id={context.labelId}
        htmlFor={own}
        {...baseStyle({ text: "caption", fontWeight: 550, color: "ink-secondary", justifySelf: "start" }, hideLabel && { position: "absolute", size: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" })}
      >
        {label}
      </label>
      <Context value={context}>{rest.children !== undefined ? rest.children : <Text {...rest} />}</Context>
      {hint && !error && <div id={`${own}h`} {...baseStyle({ text: "caption", color: "ink-tertiary" })}>{hint}</div>}
      <div role="alert" {...baseStyle({ display: error ? "flex" : "none", gap: 4, text: "caption", color: "danger" })} id={`${own}e`}>
        {error && (
          <>
            <WarnIcon />
            {error}
          </>
        )}
      </div>
    </div>
  );
}

function Text(props: Exclude<Omit<FieldProps, keyof FieldBase>, { children: ReactNode }>) {
  const { value, onChange, multiline, children: _, ...rest } = props as Value & { multiline?: boolean; children?: undefined; id?: string; type?: string };
  const field = useField(rest);
  const change = (e: { target: { value: string } }) => onChange(e.target.value);
  return multiline ? (
    <textarea rows={3} {...(rest as object)} {...field} value={value} onChange={change} {...baseStyle(inputLook, { h: "auto", py: 6, display: "block", resize: "vertical" })} />
  ) : (
    <input type="text" dir={/^(email|url|tel)$/.test(rest.type ?? "") ? "ltr" : undefined} {...(rest as object)} {...field} value={value} onChange={change} {...inputLook} />
  );
}

export interface NumberFieldProps extends NumberOptions, Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly id?: string;
  /** A short mark at the start, "W" or an icon. Drag it to change the number. */
  readonly mark?: ReactNode;
}

/** A number to type, step or drag. */
export function NumberField({ label, id, mark, className, style, ...options }: NumberFieldProps) {
  const number = useNumber(options);
  const field = useField({ id, "aria-label": label });
  const { unit, disabled } = options;
  return (
    <div
      {...baseStyle(
        {
          position: "relative", display: "inline-flex", alignItems: "center", w: "100%", minW: 0, h: "md", border: { default: "line-control", hover: "ink-tertiary", within: "focus" }, r: "sm", bg: "overlay",
          outline: { default: "none", within: "1px focus" }, opacity: disabled ? 0.5 : undefined,
        },
        { className, style },
      )}
    >
      <span
        {...number.handleProps}
        title={disabled ? undefined : "Drag to change. Shift is faster, Alt is finer."}
        {...baseStyle({ display: "grid", placeItems: "center", alignSelf: "stretch", minW: 24, ps: 6, pe: 4, color: { default: "ink-tertiary", hover: "accent" }, fontSize: 12, userSelect: "none", cursor: disabled ? "not-allowed" : "ew-resize", touchAction: "pan-y" })}
      >
        {mark ?? <DragMark />}
      </span>
      <input
        {...number.inputProps}
        {...field}
        aria-label={label}
        {...baseStyle({ grow: 1, w: "100%", minW: 0, h: "100%", ps: 2, pe: unit ? 2 : 8, m: 0, border: 0, bg: "transparent", color: "ink", outline: "none", font: "inherit", text: "input", fontVariantNumeric: "tabular-nums", cursor: { disabled: "not-allowed" }, "::placeholder": { color: "ink-tertiary", opacity: 1 } })}
      />
      {unit && options.value !== null && <span aria-hidden="true" {...baseStyle({ pe: 8, color: "ink-tertiary", fontSize: 12, userSelect: "none", pointerEvents: "none" })}>{unit}</span>}
    </div>
  );
}

const DragMark = () => (
  <svg width={10} height={10} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 2.5L1 5l2 2.5M7 2.5L9 5 7 7.5" />
  </svg>
);

type NativeBox = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "checked" | "type" | "size" | "className" | "style" | "children">;
interface CheckProps extends NativeBox, Classes {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  /** Text beside it, part of what can be pressed. */
  readonly children?: ReactNode;
}

const line = baseStyle({ display: "inline-flex", alignItems: "center", gap: 8, minH: "hit", text: "body", cursor: "pointer", position: "relative" });
/** A label has no state of its own. */
const off = baseStyle({ cursor: "not-allowed", opacity: 0.5 });

/** On or off, or for some of them: `mixed`. */
export function Checkbox({ checked, onChange, mixed = false, children, className, style, ...rest }: CheckProps & { readonly mixed?: boolean }) {
  const field = useField(rest);
  const on = checked || mixed;
  return (
    <label {...baseStyle(line, rest.disabled && off, { className, style })}>
      <span {...baseStyle({ position: "relative", display: "grid", placeItems: "center", size: 16, shrink: 0, r: 4, border: on ? "accent" : "line-control", bg: on ? "accent" : "overlay", color: "on-accent", outline: { default: "none", within: "2px focus" }, outlineOffset: 2, transition: "background-color, border-color", duration: "press" })}>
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
        <span {...baseStyle({ display: "grid", pointerEvents: "none", scale: on ? 1 : 0.6, opacity: on ? 1 : 0, transition: "scale, opacity", duration: "fast", ease: "out" })}>
          {mixed ? <MinusIcon size={14} /> : <CheckIcon size={14} />}
        </span>
      </span>
      {children}
    </label>
  );
}

/** Takes effect at once. For something that waits for a button, use a checkbox. */
export function Switch({ checked, onChange, children, className, style, ...rest }: CheckProps) {
  const field = useField(rest);
  return (
    <label {...baseStyle(line, rest.disabled && off, { className, style })}>
      {children && <span {...baseStyle({ grow: 1 })}>{children}</span>}
      <span {...baseStyle({ position: "relative", display: "inline-flex", alignItems: "center", shrink: 0, w: { default: 32, touch: 50 }, h: { default: 18, touch: 30 }, px: 2, r: "full", border: checked ? "accent" : "line-control", bg: checked ? "accent" : "control", outline: { default: "none", within: "2px focus" }, outlineOffset: 2, transition: "background-color, border-color", duration: "fast" })}>
        <input
          type="checkbox"
          role="switch"
          {...rest}
          {...(children === undefined ? field : { id: rest.id, "aria-describedby": field["aria-describedby"] })}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          {...nativeOver}
        />
        {/* Moves by margin of the room it has, so it is right in both directions and sizes. */}
        <span {...baseStyle({ w: "100%", display: "flex", pointerEvents: "none", translate: checked ? { default: "calc(100% - 12px)", touch: "calc(100% - 24px)", rtl: { default: "calc(-100% + 12px)", touch: "calc(-100% + 24px)" } } : "0px", transition: "translate", duration: "spring", ease: "spring" })}>
          <span {...baseStyle({ size: { default: 12, touch: 24 }, r: "full", bg: checked ? "on-accent" : "ink-secondary" })} />
        </span>
      </span>
    </label>
  );
}
