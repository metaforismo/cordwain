import { useRef, useState, type KeyboardEvent } from "react";
import { baseStyle } from "../style";
import { useDrag } from "../logic/drag";
import { hexOf, hsvOf, type Hsv } from "../logic/hsv";
import { parseColor, toHex } from "../theme/color";
import { Button } from "./button";
import { Field, type FieldBase } from "./field";
import { Input, InputGroup } from "./input";
import { focusRing, nativeOver } from "./look";
import { Popover } from "./popover";

export interface ColorFieldProps extends FieldBase {
  /** "#531C26". */
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Colours to start from. */
  readonly swatches?: readonly { readonly value: string; readonly label: string }[];
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly name?: string;
}
type EyeDropperWindow = { readonly EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } };

const knob = baseStyle({ position: "absolute", size: { default: 18, touch: 28 }, r: "full", border: "2px knob", shadow: "0 0 0 1px rgb(0 0 0 / .45), 0 1px 3px rgb(0 0 0 / .4)", pointerEvents: "none", translate: "-50% -50%" });

/** A colour, typed or looked for. It reads "#531C26", "#a1b" and "oklch(0.3 0.08 15)". */
export function ColorField({ value, onChange, swatches, disabled = false, required = false, name, ...field }: ColorFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const read = () => {
    if (typed === null) return;
    // "531c26" as it is copied from many tools.
    const color = parseColor(/^[\da-f]{3}([\da-f]{3})?$/i.test(typed.trim()) ? `#${typed.trim()}` : typed);
    setWrong(!color);
    if (!color) return;
    setTyped(null);
    const hex = toHex(color);
    if (hex !== value.toUpperCase()) onChange(hex);
  };
  return (
    <Field {...field} required={required} error={wrong ? "Write a colour such as #531C26 or oklch(0.3 0.08 15)." : field.error}>
      <InputGroup
        disabled={disabled}
        start={
          <Popover
            label={`Look for a colour: ${field.label}`}
            trigger={(props) => (
              <button {...props} type="button" disabled={disabled} aria-label={`Look for a colour, now ${value}`} {...baseStyle(focusRing, { position: "relative", size: { default: 20, touch: 32 }, ms: -4, p: 0, r: "xs", border: "1px line-strong", bg: value as `#${string}`, cursor: { default: "pointer", disabled: "not-allowed" }, "::before": { content: '""', position: "absolute", inset: -5 } })} />
            )}
          >
            <Finder value={value} onChange={(v) => (setTyped(null), setWrong(false), onChange(v))} swatches={swatches} />
          </Popover>
        }
      >
        <Input name={name} spellCheck={false} autoComplete="off" autoCapitalize="off" disabled={disabled} value={typed ?? value} onChange={(v) => (setTyped(v), setWrong(false))} onBlur={read} dir="ltr"
          onKeyDown={(e) => {
            if (e.key === "Enter" && typed !== null) {
              e.preventDefault();
              read();
            }
          }}
          {...baseStyle({ fontVariantNumeric: "tabular-nums" })}
        />
      </InputGroup>
    </Field>
  );
}

function Finder({ value, onChange, swatches }: Pick<ColorFieldProps, "value" | "onChange" | "swatches">) {
  const [own, setOwn] = useState<Hsv>(() => hsvOf(value));
  // A grey or black has no hue of its own, so the one that was looked for stays.
  const hsv = hexOf(own) === value.toUpperCase() ? own : hsvOf(value, own.h);
  const area = useRef<HTMLDivElement>(null);
  const start = useRef(hsv);
  const set = (next: Hsv) => {
    setOwn(next);
    onChange(hexOf(next));
  };
  const inside = (v: number) => Math.max(0, Math.min(1, v));
  const to = (x: number, y: number) => {
    const box = area.current!.getBoundingClientRect();
    set({ h: hsv.h, s: inside((x - box.left) / box.width), v: inside(1 - (y - box.top) / box.height) });
  };
  const drag = useDrag({
    onStart: (e) => {
      start.current = hsv;
      to(e.clientX, e.clientY);
      return true;
    },
    onMove: ({ event }) => to(event.clientX, event.clientY),
    onEnd: ({ cancelled }) => cancelled && set(start.current),
  });
  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.shiftKey ? 0.1 : 0.01;
    const [ds, dv] = e.key === "ArrowRight" ? [by, 0] : e.key === "ArrowLeft" ? [-by, 0] : e.key === "ArrowUp" ? [0, by] : e.key === "ArrowDown" ? [0, -by] : [0, 0];
    if (!ds && !dv) return;
    e.preventDefault();
    set({ h: hsv.h, s: inside(hsv.s + ds), v: inside(hsv.v + dv) });
  };
  const Dropper = typeof window === "undefined" ? undefined : (window as unknown as EyeDropperWindow).EyeDropper;
  return (
    <div dir="ltr" {...baseStyle({ display: "grid", gap: 12, w: 220 })}>
      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`Saturation ${Math.round(hsv.s * 100)} %, brightness ${Math.round(hsv.v * 100)} %`}
        onPointerDown={drag.onPointerDown}
        onKeyDown={onKeyDown}
        {...baseStyle(focusRing, { position: "relative", h: 140, r: "sm", bg: `hsl(${Math.round(hsv.h)} 100% 50%)`, backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)", touchAction: "none", cursor: "crosshair" })}
      >
        <span {...baseStyle(knob, { left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, bg: value as `#${string}` })} />
      </div>
      <div {...baseStyle({ position: "relative", h: { default: 24, touch: 44 }, display: "flex", alignItems: "center", r: "full", outline: { default: "none", within: "ring focus" } })}>
        <span {...baseStyle({ position: "absolute", insetX: 0, h: 10, r: "full", backgroundImage: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" })} />
        <span {...baseStyle(knob, { left: `calc(9px + ${hsv.h / 360} * (100% - 18px))`, top: "50%", bg: `hsl(${Math.round(hsv.h)} 100% 50%)` })} />
        <input type="range" min={0} max={359} value={Math.round(hsv.h)} aria-label="Hue" aria-valuetext={`${Math.round(hsv.h)} degrees`} onChange={(e) => set({ ...hsv, h: Number(e.target.value) })} {...nativeOver} />
      </div>
      {swatches && (
        <div role="group" aria-label="Colours to start from" {...baseStyle({ display: "flex", flexWrap: "wrap", gap: 6 })}>
          {swatches.map((s) => <button key={s.value} type="button" aria-label={s.label} title={s.label} aria-pressed={s.value.toUpperCase() === value.toUpperCase()} onClick={() => onChange(s.value)} {...baseStyle(focusRing, { size: { default: 24, touch: 44 }, p: 0, r: "sm", border: s.value.toUpperCase() === value.toUpperCase() ? "2px thread" : "1px line-strong", bg: s.value as `#${string}`, cursor: "pointer" })} />)}
        </div>
      )}
      {Dropper && (
        // Rejected when someone presses Escape: then nothing changes.
        <Button size="sm" onClick={() => void new Dropper().open().then((r) => onChange(r.sRGBHex.toUpperCase()), () => undefined)}>Pick from the screen</Button>
      )}
    </div>
  );
}
