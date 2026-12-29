import { Fragment } from "react";
import { baseStyle, type Classes } from "../style";
import { useSelect, type SelectOptions } from "../logic/select";
import { useField } from "./field-context";
import { CheckIcon, UpDownIcon } from "./icons";
import { panel, row, well } from "./look";

export type SelectProps<V extends string | number> = SelectOptions<V> & Classes & {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly id?: string;
  readonly placeholder?: string;
  readonly size?: "sm" | "md";
  /** Sends the value with a form. */
  readonly name?: string;
};

/** One of several, when they are too many to show. With `many`, any number of them. */
export function Select<V extends string | number>({ label, id, placeholder = "Choose", size = "md", name, className, style, ...options }: SelectProps<V>) {
  const select = useSelect(options as SelectOptions<V>);
  const field = useField({ id, "aria-label": label });
  const { selected } = select;
  const [only] = selected;
  const words = selected.length > 1 ? selected.map((o) => o.label).join(", ") : (only?.label ?? placeholder);
  return (
    <>
      <button
        {...select.buttonProps}
        {...field}
        aria-label={label}
        {...baseStyle(well, {
          display: "inline-flex", alignItems: "center", gap: 8, w: "100%", minW: 0, h: size === "sm" ? "sm" : "md", ps: 11, pe: 8, m: 0, r: size === "sm" ? "sm" : "md", shadow: "lip", bg: { default: "overlay", hover: "raised", press: "control" },
          color: only ? "ink" : "ink-tertiary", textAlign: "start", cursor: { default: "default", disabled: "not-allowed" }, opacity: { disabled: 0.5 }, touchAction: "manipulation", userSelect: "none",
        }, { className, style })}
      >
        {selected.length === 1 && only?.icon}
        <span {...baseStyle({ grow: 1, truncate: true })}>{words}</span>
        {selected.length > 1 && <span aria-hidden="true" {...baseStyle({ shrink: 0, px: 6, r: "xs", bg: "control", text: "caption", color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}>{selected.length}</span>}
        <span {...baseStyle({ color: "ink-tertiary", shrink: 0 })}><UpDownIcon /></span>
      </button>
      {name && (options.many ? options.value.map((v) => <input key={v} type="hidden" name={name} value={v} />) : <input type="hidden" name={name} value={options.value ?? ""} />)}
      {select.mounted && (
        <div {...select.listProps} aria-label={label} aria-labelledby={field["aria-labelledby"]} {...panel}>
          {options.options.map((o, i) => (
            <Fragment key={o.value}>
              {o.group && o.group !== options.options[i - 1]?.group && <div role="presentation" {...baseStyle({ ps: 35, pe: 9, pt: i ? 10 : 5, pb: 3, text: "caption", color: "ink-tertiary" })}>{o.group}</div>}
              <div {...select.optionProps(i)} {...baseStyle(row, { outline: { forcedColors: i === select.active ? "2px thread" : "none" }, outlineOffset: -2, bg: i === select.active ? "control" : "transparent", color: { disabled: "ink-tertiary" }, cursor: { disabled: "not-allowed" } })}>
                <span {...baseStyle({ w: 16, shrink: 0, color: "accent-ink" })}>{selected.includes(o) && <CheckIcon />}</span>
                {o.icon}
                <span {...baseStyle({ grow: 1, minW: 0 })}>
                  <span {...baseStyle({ display: "block", truncate: true })}>{o.label}</span>
                  {o.hint && <span {...baseStyle({ display: "block", text: "caption", color: "ink-tertiary" })}>{o.hint}</span>}
                </span>
              </div>
            </Fragment>
          ))}
        </div>
      )}
    </>
  );
}
