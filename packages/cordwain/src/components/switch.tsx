import { baseStyle } from "../style";
import { useSwitchDrag } from "../logic/switch";
import { checkLine, checkOff, type CheckProps } from "./checkbox";
import { useField } from "./field-context";
import { nativeOver } from "./look";

/** Takes effect at once. For something that waits for a button, use a checkbox. */
export function Switch({ checked, onChange, children, hint, className, style, ...rest }: CheckProps) {
  const field = useField(rest);
  const drag = useSwitchDrag({ checked, onChange, disabled: rest.disabled ?? false });
  return (
    <label data-group="" {...baseStyle(checkLine, { gap: 14 }, rest.disabled && checkOff, { className, style })}>
      {children !== undefined && (
        <span {...baseStyle({ grow: 1, minW: 0, overflowWrap: "anywhere" })}>
          {children}
          {hint && <span {...baseStyle({ display: "block", text: "caption", color: "ink-tertiary", mt: 1 })}>{hint}</span>}
        </span>
      )}
      <span
        onPointerDown={drag.onPointerDown}
        {...baseStyle({
          position: "relative", display: "inline-flex", alignItems: "center", shrink: 0, w: { default: 38, touch: 52 }, h: { default: 22, touch: 30 }, p: "calc(3px - $width-edge)", my: { default: -1, touch: -4 }, r: "full", touchAction: "pan-y",
          border: checked ? "edge accent" : "edge line-control", bg: checked ? "accent" : { default: "well", groupHover: "control-hover" }, shadow: checked ? "none" : "groove", outline: { default: "none", within: "ring focus" }, outlineOffset: 2,
          transition: "background-color, border-color", duration: "fast",
        })}
      >
        <input
          type="checkbox"
          role="switch"
          {...rest}
          {...(children === undefined ? field : { id: rest.id, "aria-describedby": field["aria-describedby"] })}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          {...nativeOver}
        />
        <span
          ref={drag.knob}
          {...baseStyle({
            size: { default: 16, touch: 24 }, r: "full", bg: "knob", border: "1px transparent", shadow: "thumb", pointerEvents: "none",
            translate: checked ? { default: "16px", touch: "22px", rtl: { default: "-16px", touch: "-22px" } } : "0px", transition: "translate, background-color", duration: "spring", ease: "spring",
          })}
        />
      </span>
    </label>
  );
}
