import { useLayoutEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from "react";
import { dayOf, daysIn, readDay, today, type Day } from "./date";
import { isRtl } from "./dom";

export type Part = "year" | "month" | "day" | "hour" | "minute" | "dayPeriod";
export type Values = Readonly<Partial<Record<Part, number>>>;
export interface Segment {
  readonly part: Part;
  readonly min: number;
  readonly max: number;
  readonly digits: number;
}
/** What is written: a part to fill in, or a sign between two. */
export type Piece = Segment | string;

const LIMITS: Readonly<Record<Part, readonly [number, number, number]>> = { year: [1, 9999, 4], month: [1, 12, 2], day: [1, 31, 2], hour: [0, 23, 2], minute: [0, 59, 2], dayPeriod: [0, 1, 2] };

/** The parts in the order of the language. */
export function piecesOf(kind: "date" | "time", locale: string | undefined, hour12?: boolean): readonly Piece[] {
  const format = new Intl.DateTimeFormat(locale, kind === "date" ? { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" } : { hour: "2-digit", minute: "2-digit", timeZone: "UTC", ...(hour12 !== undefined && { hour12 }) });
  const parts = format.formatToParts(new Date(Date.UTC(2026, 10, 22, 22, 30)));
  const half = parts.some((p) => p.type === "dayPeriod");
  return parts.map((p): Piece => {
    if (!(p.type in LIMITS)) return p.value.replace(/[\u200e\u200f\u061c]/g, "");
    const part = p.type as Part;
    const [min, max, digits] = LIMITS[part];
    return part === "hour" && half ? { part, min: 1, max: 12, digits } : { part, min, max, digits };
  });
}

/** Hours go from 1 to 12 twice where the language counts so. */
const hourOf = (v: Values) => (v.dayPeriod === undefined ? v.hour! : (v.hour! % 12) + v.dayPeriod * 12);
export function readTime(text: string | null | undefined, half: boolean): Values {
  const found = /^([01]\d|2[0-3]):([0-5]\d)/.exec(text ?? "");
  if (!found) return {};
  const hour = Number(found[1]);
  return { minute: Number(found[2]), ...(half ? { hour: hour % 12 || 12, dayPeriod: hour < 12 ? 0 : 1 } : { hour }) };
}
const joined = (kind: "date" | "time", v: Values, pieces: readonly Piece[]): string | null => {
  if (pieces.some((p) => typeof p !== "string" && v[p.part] === undefined)) return null;
  // The 31st of a shorter month is its last day.
  if (kind === "date") return dayOf(v.year!, v.month!, Math.min(v.day!, daysIn(v.year!, v.month!)));
  return `${String(hourOf(v)).padStart(2, "0")}:${String(v.minute!).padStart(2, "0")}`;
};

export interface SegmentsOptions {
  readonly kind: "date" | "time";
  /** "2026-06-03" or "14:30". Null while something is missing. */
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  readonly pieces: readonly Piece[];
  readonly disabled?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
  /** Minutes go up and down by this. */
  readonly step?: number | undefined;
  /** Before the first part, or after the last. */
  readonly onLeave?: ((way: 1 | -1) => void) | undefined;
}

/** A date or a time that is typed part by part. Every part is a small field, so a phone brings up its digits. */
export function useSegments({ kind, value, onChange, pieces, disabled = false, readOnly = false, step = 1, onLeave }: SegmentsOptions) {
  const segments = pieces.filter((p): p is Segment => typeof p !== "string");
  const half = segments.some((s) => s.part === "dayPeriod");
  const read = (v: string | null): Values => (kind === "time" ? readTime(v, half) : (readDay(v) ?? {}));
  const [draft, setDraft] = useState<Values>(() => read(value));
  const [was, setWas] = useState(value);
  const sent = useRef(value);
  if (was !== value) {
    setWas(value);
    // An answer to what was typed here says nothing new. What is half typed stays.
    if (value !== sent.current) setDraft(read(value));
  }
  useLayoutEffect(() => {
    sent.current = value;
  }, [value]);
  // Leaving a part is heard before the next render, and has to see what was just typed.
  const latest = useRef(draft);
  useLayoutEffect(() => {
    latest.current = draft;
  }, [draft]);
  const keep = (next: Values) => {
    latest.current = next;
    setDraft(next);
  };
  /** Digits typed one after the other into the same part. */
  const typed = useRef({ part: null as Part | null, text: "" });
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const put = (next: Values) => {
    keep(next);
    const whole = joined(kind, next, pieces);
    if (whole === sent.current) return;
    sent.current = whole;
    onChange(whole);
  };
  const focus = (index: number) => {
    const el = inputs.current[index];
    if (!el) return onLeave?.(index < 0 ? -1 : 1);
    el.focus();
    return el.select();
  };
  const change = (s: Segment, by: number) => {
    const old = draft[s.part];
    const now = new Date();
    if (old === undefined) {
      const at = kind === "date" ? readDay(today())! : readTime(`${String(now.getHours()).padStart(2, "0")}:00`, half);
      return put({ ...draft, [s.part]: (at as Values)[s.part]! });
    }
    const size = s.max - s.min + 1;
    // Past the end comes the start. A year has no such end.
    const to = s.part === "year" ? Math.max(s.min, Math.min(s.max, old + by)) : s.min + ((((s.part === "minute" && Math.abs(by) !== 1 ? Math.round((old + by) / Math.abs(by)) * Math.abs(by) : old + by) - s.min) % size) + size) % size;
    return put({ ...draft, [s.part]: to });
  };
  const type = (s: Segment, index: number, digit: string): void => {
    if (s.part === "dayPeriod") return;
    const before = typed.current.part === s.part ? typed.current.text : "";
    let text = before + digit;
    // There is no 34th: the 4 is the month.
    if (before && Number(text) > s.max && index < segments.length - 1) {
      focus(index + 1);
      return type(segments[index + 1]!, index + 1, digit);
    }
    if (text.length > s.digits || Number(text) > s.max) text = digit;
    typed.current = { part: s.part, text };
    const n = Number(text);
    const next = { ...latest.current, [s.part]: n >= s.min ? n : undefined } as Values;
    // The first digits of a year are not a year yet: nobody hears of the year 20.
    if (n < s.min || (s.part === "year" && text.length < s.digits)) keep(next);
    else put(next);
    // Nothing more can come: on to the next.
    if (text.length === s.digits || n * 10 > s.max) if (index < segments.length - 1) focus(index + 1);
  };
  /** What was typed is done: "26" is this century, and the 31st of a shorter month is its last day. */
  const settle = () => {
    const { part, text } = typed.current;
    typed.current = { part: null, text: "" };
    const v = latest.current;
    const next = part === "year" && text.length <= 2 && v.year !== undefined ? { ...v, year: 2000 + v.year } : v;
    const whole = joined(kind, next, pieces);
    put(whole === null ? { ...next } : read(whole));
  };
  const clear = (s: Segment) => {
    typed.current = { part: null, text: "" };
    const { [s.part]: _, ...rest } = draft;
    put(rest);
  };

  /** What the field shows: the digits as typed, and in full once they are not being typed any more. */
  const textIn = (s: Segment) => {
    const v = draft[s.part];
    if (typed.current.part === s.part && typed.current.text) return typed.current.text;
    return v === undefined || s.part === "dayPeriod" ? "" : String(v).padStart(s.digits, "0");
  };
  return {
    segments, draft, textIn, focus,
    empty: segments.every((s) => draft[s.part] === undefined),
    inputProps: (s: Segment, index: number) => ({
      ref: (el: HTMLInputElement | null) => {
        inputs.current[index] = el;
      },
      type: "text",
      inputMode: s.part === "dayPeriod" ? ("none" as const) : ("numeric" as const),
      role: "spinbutton",
      autoComplete: "off",
      spellCheck: false,
      disabled,
      readOnly,
      value: textIn(s),
      "aria-valuemin": s.min,
      "aria-valuemax": s.max,
      "aria-valuenow": draft[s.part],
      onFocus: (e: { currentTarget: HTMLInputElement }) => {
        typed.current = { part: null, text: "" };
        e.currentTarget.select();
      },
      onBlur: () => {
        if (!readOnly) settle();
      },
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        const data = (e.nativeEvent as InputEvent).data ?? "";
        // Digits of other scripts are digits too.
        for (const c of data) {
          const digit = /\p{Nd}/u.test(c) ? digitOf(c) : null;
          if (digit !== null) type(s, index, digit);
          else if (/[ap]/i.test(c) && s.part === "dayPeriod") put({ ...draft, dayPeriod: /a/i.test(c) ? 0 : 1 });
          else if (/[\s/.\-:,]/.test(c) && index < segments.length - 1 && draft[s.part] !== undefined) focus(index + 1);
        }
      },
      onPaste: (e: ClipboardEvent) => {
        e.preventDefault();
        if (readOnly || disabled) return;
        const text = e.clipboardData.getData("text").trim();
        const found = kind === "date" ? (readDay(text.slice(0, 10)) ?? byOrder(text, segments)) : readTime(text.padStart(5, "0"), half);
        if (Object.keys(found).length) put(found);
      },
      onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // The form is sent with what is written, not with what was there before.
        if (e.key === "Enter" && typed.current.text && !readOnly) settle();
        const on = isRtl(e.currentTarget) ? "ArrowLeft" : "ArrowRight";
        const big = s.part === "year" ? 5 : s.part === "minute" ? 15 : s.part === "day" ? 7 : 3;
        const by = s.part === "minute" ? step : 1;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") focus(index + (e.key === on ? 1 : -1));
        else if (readOnly) return;
        else if (e.key === "ArrowUp") change(s, by);
        else if (e.key === "ArrowDown") change(s, -by);
        else if (e.key === "PageUp") change(s, big);
        else if (e.key === "PageDown") change(s, -big);
        else if (e.key === "Home") put({ ...draft, [s.part]: s.min });
        else if (e.key === "End") put({ ...draft, [s.part]: s.max });
        else if (e.key === "Backspace" || e.key === "Delete") {
          if (draft[s.part] === undefined && !typed.current.text && e.key === "Backspace") focus(index - 1);
          else clear(s);
        } else return;
        if (/^(Arrow(Up|Down)|Page|Home|End)/.test(e.key)) typed.current = { part: null, text: "" };
        e.preventDefault();
      },
    }),
  };
}
/** A decimal digit of any script. They come in tens that start with zero. */
function digitOf(c: string): string {
  const code = c.codePointAt(0)!;
  let zero = code;
  while (code - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String(code - zero);
}
/** "3/6/2026" as the language of the field writes it. */
function byOrder(text: string, segments: readonly Segment[]): Values {
  const numbers = text.match(/\d+/g) ?? [];
  if (numbers.length !== segments.length) return {};
  const v = Object.fromEntries(segments.map((s, i) => [s.part, Number(numbers[i])])) as Values;
  const year = v.year! < 100 ? v.year! + 2000 : v.year!;
  return dayOf(year, v.month!, v.day!) ? { ...v, year } : {};
}
export type { Day };
