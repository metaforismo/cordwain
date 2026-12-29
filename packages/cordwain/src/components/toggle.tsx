import { useState, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useRoving } from "../logic/roving";
import { Button, type ButtonProps } from "./button";
import { IconButton } from "./icon-button";
import { focusRing } from "./look";

export interface ToggleProps extends Omit<ButtonProps, "pressed" | "onChange" | "busy" | "variant"> {
  /** Whether it is down. */
  readonly pressed: boolean;
  readonly onChange: (pressed: boolean) => void;
  /** A name for a button that shows only an icon. It becomes the tooltip as well. */
  readonly label?: string;
}

/** A button that stays down until it is pressed again. For a setting with a sentence beside it, `Switch` is clearer. */
export function Toggle({ pressed, onChange, label, children, icon, ...rest }: ToggleProps) {
  const props = { ...rest, pressed, variant: "quiet", onClick: () => onChange(!pressed) } as const;
  return label !== undefined ? <IconButton {...props} label={label}>{icon ?? children}</IconButton> : <Button {...props} icon={icon}>{children}</Button>;
}

export interface ToggleItem<V extends string> {
  readonly value: V;
  readonly label: string;
  /** Shown instead of the label, which stays as the name. */
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
}
export type ToggleGroupProps<V extends string> = Classes & {
  readonly label: string;
  readonly options: readonly ToggleItem<V>[];
  readonly disabled?: boolean;
  readonly size?: "sm" | "md";
} & (
    | { /** Any number of them can be down. */ readonly many: true; readonly value: readonly V[]; readonly onChange: (value: readonly V[]) => void }
    | { readonly many?: false; readonly value: V | null; readonly onChange: (value: V | null) => void }
  );

/** Several toggles that belong together, one stop for Tab. When one must always be on, `Segmented` says so. */
export function ToggleGroup<V extends string>(props: ToggleGroupProps<V>) {
  const { label, options, disabled = false, size = "md", className, style } = props;
  const isOn = (v: V) => (props.many ? props.value.includes(v) : props.value === v);
  const flip = (v: V) => {
    if (props.many) props.onChange(isOn(v) ? props.value.filter((x) => x !== v) : options.map((o) => o.value).filter((x) => x === v || props.value.includes(x)));
    else props.onChange(isOn(v) ? null : v);
  };
  // Moving does not press. Tab comes back to where it was.
  const [last, setLast] = useState(-1);
  const roving = useRoving({ count: options.length, isDisabled: (i) => disabled || (options[i]?.disabled ?? false), selected: last, onSelect: setLast });
  return (
    <div role="group" aria-label={label} {...baseStyle({ display: "inline-flex", maxW: "100%", r: size === "sm" ? "sm" : "md", border: "edge line-strong", bg: "overlay", shadow: "lip", overflow: "clip", opacity: disabled ? 0.5 : undefined }, { className, style })}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={isOn(o.value)}
          aria-label={o.icon ? o.label : undefined}
          title={o.icon ? o.label : undefined}
          disabled={disabled || o.disabled}
          {...roving(i)}
          onFocus={() => setLast(i)}
          onClick={() => flip(o.value)}
          {...baseStyle(focusRing, {
            display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minW: size === "sm" ? "sm" : "md", minH: size === "sm" ? "calc($control-sm - 2px)" : "calc($control-md - 2px)", px: o.icon ? 6 : 12, py: 0, m: 0, border: 0, borderS: i ? "line" : 0, font: "inherit", text: "label",
            bg: isOn(o.value) ? "selected" : { default: "transparent", hover: "control", press: "control-hover" }, color: isOn(o.value) ? "accent-ink" : { default: "ink-secondary", hover: "ink" }, shadow: isOn(o.value) ? "groove" : "none",
            cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: disabled ? 1 : 0.45 }, transition: "background-color, color", duration: "fast", outlineOffset: -3,
            outline: { default: "none", focus: "ring focus", forcedColors: { default: isOn(o.value) ? "2px thread" : "none", focus: "4px ink" } },
          })}
        >
          {o.icon ?? <span {...baseStyle({ truncate: true })}>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}
