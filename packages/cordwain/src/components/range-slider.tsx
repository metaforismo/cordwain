import { baseStyle, type Classes } from "../style";
import { useCoarse } from "../logic/media";
import { useRange, type Pair, type RangeOptions } from "../logic/range";
import { useField } from "./field-context";
import { focusRing, pricked, sewn } from "./look";
import { seam, thumb, track } from "./slider";

export interface RangeSliderProps extends Omit<RangeOptions, "thumb">, Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  /** What the two ends are called. */
  readonly ends?: readonly [string, string];
  /** Words for a value: "€ 40". Shown under the ends and read out. */
  readonly format?: (value: number) => string;
  /** Sends both values with a form, under the same name. */
  readonly name?: string;
}

/** From here to there. The seam runs between the two ends, and it can be taken in the middle. */
export function RangeSlider({ label, ends = ["From", "To"], format, name, className, style, ...options }: RangeSliderProps) {
  const size = useCoarse() ? 28 : 20;
  const range = useRange({ ...options, thumb: () => size });
  const field = useField({ "aria-label": label });
  const { value, disabled = false } = options;
  const [a, b] = [range.part(value[0]), range.part(value[1])];
  const labelled = field["aria-labelledby"];
  return (
    <div role="group" aria-label={label} aria-labelledby={labelled} aria-describedby={field["aria-describedby"]} {...baseStyle({ display: "grid", gap: 2, w: "100%", minW: 0, opacity: disabled ? 0.5 : undefined }, { className, style })}>
      <div {...range.trackProps} {...baseStyle({ position: "relative", h: { default: 24, touch: 44 }, display: "flex", alignItems: "center", touchAction: "pan-y", cursor: disabled ? "not-allowed" : "default", "--thumb": `${size}px` })}>
        <span {...track} />
        <span {...baseStyle(seam, pricked, { insetX: 6 })} />
        <span {...baseStyle(seam, { start: `calc(var(--thumb) / 2 + ${a} * (100% - var(--thumb)))`, w: `calc(${b - a} * (100% - var(--thumb)))`, bg: "well" })} />
        <span {...baseStyle(seam, sewn, { start: `calc(var(--thumb) / 2 + ${a} * (100% - var(--thumb)))`, w: `calc(${b - a} * (100% - var(--thumb)))` })} />
        <span data-between="" {...baseStyle({ position: "absolute", insetY: 0, start: `calc(var(--thumb) / 2 + ${a} * (100% - var(--thumb)))`, w: `calc(${b - a} * (100% - var(--thumb)))`, cursor: disabled ? "not-allowed" : { default: "grab", press: "grabbing" } })} />
        {([0, 1] as const).map((i) => (
          <span
            key={i}
            {...range.thumbProps(i)}
            aria-label={label ? `${label}, ${ends[i].toLowerCase()}` : ends[i]}
            aria-valuetext={format?.(value[i])}
            aria-invalid={field["aria-invalid"]}
            {...baseStyle(thumb, focusRing, { start: `calc(${i ? b : a} * (100% - var(--thumb)))`, pointerEvents: "auto", cursor: disabled ? "not-allowed" : { default: "grab", press: "grabbing" }, z: i === 0 && value[0] === value[1] && a > 0.5 ? 1 : undefined })}
          />
        ))}
      </div>
      {format && (
        <div aria-hidden="true" {...baseStyle({ display: "flex", justifyContent: "space-between", gap: 8, text: "label", color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}>
          <span>{format(value[0])}</span>
          <span>{format(value[1])}</span>
        </div>
      )}
      {name && value.map((v, i) => <input key={i} type="hidden" name={name} value={v} />)}
    </div>
  );
}
export type { Pair };
