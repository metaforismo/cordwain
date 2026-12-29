import { baseStyle, type Classes } from "../style";
import { CheckIcon, WarnIcon } from "./icons";
import { focusRing, hidden, pricked, sewn, sewnDown } from "./look";

export interface Step {
  readonly label: string;
  readonly hint?: string;
  /** Something in it has to be put right. */
  readonly wrong?: boolean;
}
export interface StepperProps extends Classes {
  readonly label: string;
  /** The steps in their order. */
  readonly steps: readonly Step[];
  /** The step that is being done, from 0. As many as there are steps means all are done. */
  readonly current: number;
  /** Lets people go back to a step they have done. */
  readonly onChange?: (index: number) => void;
  /** One under the other. */
  readonly upright?: boolean;
}

/** The way through something long. What is done is sewn, what is still to come is only pricked. */
export function Stepper({ label, steps, current, onChange, upright = false, className, style }: StepperProps) {
  return (
    <ol aria-label={label} {...baseStyle({ display: "flex", flexDirection: upright ? "column" : "row", m: 0, p: 0, listStyle: "none", w: upright ? "auto" : "100%", minW: 0 }, { className, style })}>
      {steps.map((s, i) => {
        const done = i < current;
        const here = i === current;
        const last = i === steps.length - 1;
        const words = s.wrong ? "To put right: " : done ? "Done: " : here ? "" : "To come: ";
        const mark = (
          <span aria-hidden="true" {...baseStyle({ display: "grid", placeItems: "center", size: 26, shrink: 0, r: "full", text: "label", fontVariantNumeric: "tabular-nums", border: s.wrong ? "edge danger" : done || here ? "edge accent" : "edge line-control", bg: s.wrong ? "overlay" : done ? "accent" : "overlay", color: s.wrong ? "danger" : done ? "on-accent" : here ? "accent-ink" : "ink-tertiary", outline: here ? "ring thread" : "none", outlineOffset: 2 })}>
            {s.wrong ? <WarnIcon /> : done ? <CheckIcon size={14} /> : i + 1}
          </span>
        );
        const text = (
          <span {...baseStyle({ display: "block", minW: 0, pb: upright && !last ? 22 : 0, pt: upright ? 3 : 0 })}>
            <span {...hidden}>{words}</span>
            <span {...baseStyle({ display: "block", text: "label", color: s.wrong ? "danger" : here || done ? "ink" : "ink-tertiary", overflowWrap: "anywhere" })}>{s.label}</span>
            {s.hint && <span {...baseStyle({ display: "block", text: "caption", color: "ink-tertiary" })}>{s.hint}</span>}
          </span>
        );
        const seam = last ? null : upright ? (
          <span aria-hidden="true" {...baseStyle({ position: "absolute", top: 32, bottom: 6, start: 12, w: "$width-seam", overflow: "hidden" }, done ? sewnDown : { backgroundImage: "radial-gradient(circle, $line-control $width-hole, transparent calc($width-hole * 1.45))", backgroundSize: "100% $width-pitch", backgroundRepeat: "round" })} />
        ) : (
          <span aria-hidden="true" {...baseStyle({ position: "absolute", top: 12, start: 34, end: 8, h: "$width-seam" }, done ? sewn : pricked)} />
        );
        const look = baseStyle({ display: "flex", flexDirection: upright ? "row" : "column", alignItems: "flex-start", gap: upright ? 12 : 8, minW: 0, m: 0, p: 0, border: 0, bg: "transparent", color: "inherit", font: "inherit", textAlign: "start" });
        return (
          <li key={i} aria-current={here ? "step" : undefined} {...baseStyle({ position: "relative", minH: upright && !last ? 60 : 0, grow: last && !upright ? 0 : 1, basis: last || upright ? "auto" : 0, minW: 0, pe: last || upright ? 0 : 12 })}>
            {seam}
            {onChange && done ? <button type="button" onClick={() => onChange(i)} {...baseStyle(look, focusRing, { r: "sm", cursor: "pointer" })}>{mark}{text}</button> : <span {...look}>{mark}{text}</span>}
          </li>
        );
      })}
    </ol>
  );
}
