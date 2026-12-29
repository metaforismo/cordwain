import { useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";
import { isRtl } from "./dom";
import { useDrag } from "./drag";

export interface NumberOptions {
  /** `null` is no number: nothing set, or several different ones. */
  readonly value: number | null;
  /** Every step on the way, while dragging or holding a key. */
  readonly onChange: (value: number) => void;
  /** Once at the end of a drag, a typed value or a key: one step to undo. */
  readonly onCommit?: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** After the number, such as "kg". */
  readonly unit?: string;
  readonly disabled?: boolean;
  /** What to say for `null`, such as "Mixed". */
  readonly empty?: string;
  /** Pixels to drag for one step. */
  readonly pixelsPerStep?: number;
}

/** 0.1 + 0.2 is 0.3 here: as many decimals as the step has, and two more for small steps. */
const tidy = (value: number, step: number) => {
  const decimals = Math.min(6, (String(step).split(".")[1]?.length ?? 0) + 1);
  return Number(value.toFixed(Math.max(2, decimals)));
};

/**
 * Reads "16", "16 px", "1,5" and "12 * 2 + 4". Null when it is anything else.
 * Only numbers, brackets and the four operations, read by hand.
 */
export function readNumber(text: string, unit = ""): number | null {
  let rest = text.trim().replaceAll(",", ".");
  if (unit && rest.toLowerCase().endsWith(unit.toLowerCase())) rest = rest.slice(0, -unit.length);
  rest = rest.replace(/\s+/g, "").replaceAll("−", "-").replaceAll("×", "*").replaceAll("÷", "/");
  if (!rest || rest.length > 100) return null;
  let at = 0;
  const sum = (depth: number): number => {
    let value = product(depth);
    while (rest[at] === "+" || rest[at] === "-") value = rest[at++] === "+" ? value + product(depth) : value - product(depth);
    return value;
  };
  const product = (depth: number): number => {
    let value = factor(depth);
    while (rest[at] === "*" || rest[at] === "/") value = rest[at++] === "*" ? value * factor(depth) : value / factor(depth);
    return value;
  };
  const factor = (depth: number): number => {
    if (depth > 20) return NaN;
    if (rest[at] === "-") return at++, -factor(depth + 1);
    if (rest[at] === "+") return at++, factor(depth + 1);
    if (rest[at] === "(") {
      at++;
      const value = sum(depth + 1);
      return rest[at++] === ")" ? value : NaN;
    }
    const digits = /^(\d+\.?\d*|\.\d+)/.exec(rest.slice(at))?.[0];
    if (!digits) return NaN;
    at += digits.length;
    return Number(digits);
  };
  const value = sum(0);
  return at === rest.length && Number.isFinite(value) ? value : null;
}

/** A number to type, to step with the arrow keys, and to change by dragging its handle. Shift is ten times faster, Alt ten times finer. */
export function useNumber({ value, onChange, onCommit, min = -Infinity, max = Infinity, step = 1, unit = "", disabled = false, empty = "", pixelsPerStep = 2 }: NumberOptions) {
  const [typed, setTyped] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef({ exact: 0, from: 0 as number | null, last: 0 as number | null, sign: 1 });
  /** What the arrow keys have made so far, until the key is let go. */
  const stepped = useRef<number | null>(null);
  const clamp = (v: number) => tidy(Math.max(min, Math.min(max, v)), step);
  const shown = value === null ? "" : String(tidy(value, step));

  const commitTyped = () => {
    if (typed === null) return;
    const read = readNumber(typed, unit);
    setTyped(null);
    if (read === null || clamp(read) === value) return;
    onChange(clamp(read));
    onCommit?.(clamp(read));
  };
  const commitSteps = () => {
    if (stepped.current === null) return;
    const last = stepped.current;
    stepped.current = null;
    onCommit?.(last);
  };
  const stepBy = (steps: number) => {
    const from = (typed === null ? null : readNumber(typed, unit)) ?? stepped.current ?? value ?? 0;
    // From 13 with steps of 5 the next one up is 15.
    const grid = Number.isInteger(steps) ? step : step / 10;
    const next = clamp((steps > 0 ? Math.floor(from / grid + 1e-6) : Math.ceil(from / grid - 1e-6)) * grid + steps * step);
    setTyped(null);
    if (next === value) return;
    stepped.current = next;
    onChange(next);
  };

  const handle = useDrag({
    threshold: 3,
    onStart: (e) => {
      if (disabled) return false;
      // No text selection, and the field keeps or gets no focus until this turns out to be a click.
      e.preventDefault();
      drag.current = { exact: value ?? 0, from: value, last: value, sign: isRtl(e.currentTarget) ? -1 : 1 };
      return true;
    },
    onMove: ({ stepX, event }) => {
      const d = drag.current;
      const speed = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
      // Added up move by move, so a change of speed on the way does not jump. Kept inside the limits, so turning back answers at once.
      d.exact = Math.max(min, Math.min(max, d.exact + ((stepX * d.sign) / pixelsPerStep) * step * speed));
      const grid = event.altKey ? step / 10 : step;
      const next = clamp(Math.round(d.exact / grid) * grid);
      if (next !== d.last) onChange((d.last = next));
    },
    onEnd: ({ cancelled }) => {
      const { from, last } = drag.current;
      if (last === null || last === from) return;
      if (cancelled) {
        if (from !== null) onChange(from);
      } else onCommit?.(last);
    },
    onTap: () => {
      input.current?.focus();
      input.current?.select();
    },
  });

  return {
    typing: typed !== null,
    handleProps: { onPointerDown: handle.onPointerDown, "aria-hidden": true } as const,
    inputProps: {
      ref: input,
      type: "text",
      inputMode: "decimal",
      role: "spinbutton",
      autoComplete: "off",
      spellCheck: false,
      disabled,
      placeholder: empty,
      value: typed ?? shown,
      "aria-valuenow": value ?? undefined,
      "aria-valuemin": Number.isFinite(min) ? min : undefined,
      "aria-valuemax": Number.isFinite(max) ? max : undefined,
      "aria-valuetext": value === null ? empty || "Not set" : unit ? `${shown} ${unit}` : undefined,
      "data-takes-escape": typed !== null || undefined,
      onChange: (e: ChangeEvent<HTMLInputElement>) => setTyped(e.target.value),
      onFocus: (e: FocusEvent<HTMLInputElement>) => e.currentTarget.select(),
      onBlur: () => {
        commitTyped();
        commitSteps();
      },
      onKeyUp: (e: KeyboardEvent) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") commitSteps();
      },
      onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
          if (typed !== null) {
            e.preventDefault();
            commitTyped();
          }
          e.currentTarget.select();
        } else if (e.key === "Escape" && typed !== null) {
          e.preventDefault();
          e.stopPropagation();
          setTyped(null);
        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          stepBy((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1));
        }
      },
    },
  } as const;
}
