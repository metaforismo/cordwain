import { useLayoutEffect, useRef } from "react";
import { baseStyle, type Classes } from "../style";
import { useLatest } from "../logic/dom";
import { useField } from "./field-context";
import { nativeOver, pricked, sewn } from "./look";

export interface SliderProps extends Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** Once, when the thumb is let go or the key comes up. */
  readonly onCommit?: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly disabled?: boolean;
  /** Sends the value with a form. */
  readonly name?: string;
  /** Words for the value: "50 %", "Large". Shown after the slider and read out. */
  readonly format?: (value: number) => string;
  /** Small marks on the track. */
  readonly marks?: readonly number[];
}

export const track = baseStyle({ position: "absolute", insetX: 0, h: 8, r: "full", bg: "well", shadow: "groove", border: "1px transparent" });
export const seam = baseStyle({ position: "absolute", h: "$width-seam" });
export const thumb = baseStyle({
  position: "absolute", size: { default: 20, touch: 28 }, r: "full", bg: "knob", border: "edge line-control", shadow: "thumb", pointerEvents: "none", scale: { default: 1, press: 1.12 },
  transition: "scale, border-color", duration: "fast", ease: "out",
});

/** A value along a line. Underneath is the browser's own slider, so keys, touch and screen readers work as everywhere. */
export function Slider({ label, value, onChange, onCommit, min = 0, max = 100, step = 1, disabled = false, name, format, marks, className, style }: SliderProps) {
  const committed = useLatest((v: number) => onCommit?.(v));
  const field = useField({ "aria-label": label });
  const at = (v: number) => (max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = input.current;
    // React's onChange is the browser's `input` event. The real `change` comes at the end.
    const done = () => el && committed(Number(el.value));
    el?.addEventListener("change", done);
    return () => el?.removeEventListener("change", done);
  }, [committed]);
  return (
    <div {...baseStyle({ display: "flex", alignItems: "center", gap: 12, w: "100%", minW: 0, opacity: disabled ? 0.5 : undefined }, { className, style })}>
      <span {...baseStyle({ position: "relative", grow: 1, minW: 60, h: { default: 24, touch: 44 }, display: "flex", alignItems: "center", "--thumb": { default: "20px", touch: "28px" }, "--ring": { default: "transparent", within: "$focus" } })}>
        <span {...track} />
        <span {...baseStyle(seam, pricked, { insetX: 6 })} />
        {/* The seam is sewn up to the thumb. */}
        <span {...baseStyle(seam, { start: 6, w: `calc(${at(value)} * (100% - 12px))`, bg: "well" })} />
        <span {...baseStyle(seam, sewn, { start: 6, w: `calc(${at(value)} * (100% - 12px))` })} />
        {marks?.map((m) => <span key={m} {...baseStyle({ position: "absolute", start: `calc(var(--thumb) / 2 - 1px + ${at(m)} * (100% - var(--thumb)))`, top: "calc(50% + 11px)", w: 2, h: 4, bg: m <= value ? "thread" : "line-control" })} />)}
        <span {...baseStyle(thumb, { start: `calc(${at(value)} * (100% - var(--thumb)))`, outline: "ring var(--ring)", outlineOffset: 2 })} />
        <input
          ref={input}
          type="range"
          {...field}
          name={name}
          aria-label={label}
          aria-valuetext={format?.(value)}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          {...baseStyle(nativeOver, { appearance: "auto", touchAction: "pan-y", cursor: { default: "default", disabled: "not-allowed" } })}
        />
      </span>
      {format && <output aria-hidden="true" {...baseStyle({ shrink: 0, minW: 40, textAlign: "end", text: "label", color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}>{format(value)}</output>}
    </div>
  );
}
