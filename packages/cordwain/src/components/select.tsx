import { Fragment } from "react";
import { baseStyle, type Classes } from "../style";
import { useSelect, type SelectOptions } from "../logic/select";
import { useField } from "./field";
import { CheckIcon, UpDownIcon } from "./icons";
import { focusRing, panel, row } from "./look";

export interface SelectProps<V extends string | number> extends SelectOptions<V>, Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly id?: string;
  readonly placeholder?: string;
  readonly size?: "sm" | "md";
  /** Sends the value with a form. */
  readonly name?: string;
}

/** One of several, when they are too many to show. */
export function Select<V extends string | number>({ label, id, placeholder = "Choose", size = "md", name, className, style, ...options }: SelectProps<V>) {
  const select = useSelect(options);
  const field = useField({ id, "aria-label": label });
  const { selected } = select;
  return (
    <>
      <button
        {...select.buttonProps}
        {...field}
        aria-label={label}
        {...baseStyle(focusRing, {
          display: "inline-flex", alignItems: "center", gap: 6, w: "100%", minW: 0, h: size === "sm" ? "sm" : "md", ps: 8, pe: 4, m: 0, border: { default: "line-control", hover: "ink-tertiary", invalid: "danger" }, r: "sm", bg: { default: "overlay", press: "control" },
          color: selected ? "ink" : "ink-tertiary", font: "inherit", text: "input", textAlign: "start", cursor: { default: "default", disabled: "not-allowed" }, opacity: { disabled: 0.5 }, touchAction: "manipulation", userSelect: "none",
        }, { className, style })}
      >
        {selected?.icon}
        <span {...baseStyle({ grow: 1, truncate: true })}>{selected?.label ?? placeholder}</span>
        <span {...baseStyle({ color: "ink-tertiary", shrink: 0 })}><UpDownIcon /></span>
      </button>
      {name && <input type="hidden" name={name} value={options.value ?? ""} />}
      {select.mounted && (
        <div {...select.listProps} aria-label={label} aria-labelledby={field["aria-labelledby"]} {...panel}>
          {options.options.map((o, i) => (
            <Fragment key={o.value}>
              {o.group && o.group !== options.options[i - 1]?.group && <div role="presentation" {...baseStyle({ ps: 32, pe: 8, pt: i ? 8 : 4, pb: 2, text: "caption", color: "ink-tertiary" })}>{o.group}</div>}
              <div {...select.optionProps(i)} {...baseStyle(row, { bg: i === select.active ? "control" : "transparent", color: { disabled: "ink-tertiary" }, cursor: { disabled: "not-allowed" } })}>
                <span {...baseStyle({ w: 16, shrink: 0, color: "accent" })}>{o.value === options.value && <CheckIcon />}</span>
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
