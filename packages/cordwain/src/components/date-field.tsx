import { useId, useMemo, useRef, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import type { DayRange } from "../logic/calendar";
import { pageLocale, wordsFor, type Day } from "../logic/date";
import { useMedia } from "../logic/media";
import { piecesOf, useSegments, type Part } from "../logic/segments";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { useField } from "./field-context";
import { IconButton } from "./icon-button";
import { CalendarIcon } from "./icons";
import { well } from "./look";
import { Popover } from "./popover";

const NAMES: Readonly<Record<Part, string>> = { year: "Year", month: "Month", day: "Day", hour: "Hour", minute: "Minute", dayPeriod: "Morning or afternoon" };
const EMPTY: Readonly<Record<Part, string>> = { year: "yyyy", month: "mm", day: "dd", hour: "--", minute: "--", dayPeriod: "--" };

interface Common extends Classes {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly disabled?: boolean;
  readonly readOnly?: boolean;
  /** Sends the value with a form. */
  readonly name?: string;
  /** Default: the language of the page. */
  readonly locale?: string;
}
export interface DateFieldProps extends Common {
  /** "2026-06-03", in every language. Null while it is not complete. */
  readonly value: Day | null;
  readonly onChange: (value: Day | null) => void;
  readonly min?: Day;
  readonly max?: Day;
}
export interface TimeFieldProps extends Common {
  /** "14:30". Null while it is not complete. */
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  /** Minutes the arrow keys move by. Any minute can be typed. */
  readonly step?: number;
  /** Counts to 12 twice. Default: as the language does. */
  readonly hour12?: boolean;
}

interface PartsProps {
  readonly kind: "date" | "time";
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  /** What the parts belong to: words, or the id of an element that says it. */
  readonly label?: string | undefined;
  readonly labelId?: string | undefined;
  readonly id?: string | undefined;
  readonly invalid: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly locale: string | undefined;
  readonly step?: number | undefined;
  readonly hour12?: boolean | undefined;
  readonly onLeave?: (way: 1 | -1) => void;
}
/** The parts themselves, without a box. */
function Parts({ kind, value, onChange, label, labelId, id, invalid, disabled, readOnly, locale = pageLocale(), step, hour12, onLeave }: PartsProps) {
  const pieces = useMemo(() => piecesOf(kind, locale, hour12), [kind, locale, hour12]);
  const field = useSegments({ kind, value, onChange, pieces, disabled, readOnly, step, onLeave });
  const own = useId();
  let index = -1;
  return (
    <span dir="ltr" {...baseStyle({ display: "inline-flex", alignItems: "center", minW: 0, whiteSpace: "pre" })}>
      {pieces.map((p, i) => {
        if (typeof p === "string") return <span key={i} aria-hidden="true" {...baseStyle({ color: "ink-tertiary", px: 1 })}>{p}</span>;
        index++;
        const v = field.draft[p.part];
        const props = field.inputProps(p, index);
        const words = v === undefined ? "Empty" : p.part === "month" ? wordsFor(`2023-${String(v).padStart(2, "0")}-01`, locale, { month: "long" }) : p.part === "dayPeriod" ? (v ? "PM" : "AM") : undefined;
        return (
          <input
            key={p.part}
            {...props}
            id={(index === 0 ? id : undefined) ?? own + p.part}
            aria-label={label ? `${NAMES[p.part]}, ${label}` : NAMES[p.part]}
            aria-labelledby={labelId && `${(index === 0 ? id : undefined) ?? own + p.part} ${labelId}`}
            aria-valuetext={words}
            aria-invalid={invalid || undefined}
            placeholder={EMPTY[p.part]}
            {...(p.part === "dayPeriod" && { value: v === undefined ? "" : v ? "PM" : "AM" })}
            {...baseStyle({ w: `calc(${p.digits}ch + ${p.part === "dayPeriod" ? 8 : p.part === "month" && v === undefined ? 14 : 6}px)`, h: { default: 24, touch: 32 }, m: 0, p: 0, border: 0, r: "xs", bg: { default: "transparent", focus: "selected" }, color: "ink", font: "inherit", text: "input", textAlign: "center", fontVariantNumeric: "tabular-nums", outline: "none", cursor: disabled ? "not-allowed" : "text", "::placeholder": { color: "ink-tertiary", opacity: 1 }, "::selection": { bg: "transparent" } })}
          />
        );
      })}
    </span>
  );
}

function Box({ label, disabled, invalid, fixed, end, children, className, style }: { readonly label: string | undefined; readonly disabled: boolean; readonly invalid: boolean; readonly fixed: boolean; readonly end?: ReactNode; readonly children: ReactNode } & Classes) {
  const field = useField({ "aria-label": label });
  return (
    <div
      role="group" aria-label={label} aria-labelledby={field["aria-labelledby"]} aria-describedby={field["aria-describedby"]} aria-invalid={invalid || undefined}
      onPointerDown={(e) => {
        // Beside the parts is still the field: the first one that is empty, or the last.
        if (disabled || (e.target as Element).closest("input,button,[popover]")) return;
        e.preventDefault();
        const all = [...e.currentTarget.querySelectorAll<HTMLInputElement>("input[role=spinbutton]")];
        (all.find((i) => !i.value) ?? all.at(-1))?.focus();
      }}
      {...baseStyle(well, { display: "inline-flex", alignItems: "center", gap: 8, w: "100%", minW: 0, minH: "md", ps: 8, pe: end ? 1 : 8, py: 0, cursor: disabled ? "not-allowed" : "text", opacity: disabled ? 0.5 : undefined }, fixed && { bg: "transparent", shadow: "none" }, { className, style })}
    >
      {children}
      {end && <span {...baseStyle({ display: "flex", ms: "auto" })}>{end}</span>}
    </div>
  );
}
const outside = (v: Day | null | undefined, min?: Day, max?: Day) => Boolean(v && ((min && v < min) || (max && v > max)));

/** A date, typed part by part in the order of the language. */
export function DateField({ label, value, onChange, min, max, disabled = false, readOnly = false, name, locale, className, style }: DateFieldProps) {
  const field = useField({ "aria-label": label });
  const invalid = Boolean(field["aria-invalid"]) || outside(value, min, max);
  return (
    <Box label={label} disabled={disabled} invalid={invalid} fixed={readOnly} className={className} style={style}>
      <Parts kind="date" value={value} onChange={onChange} label={label} labelId={field["aria-labelledby"]} id={field.id} invalid={invalid} disabled={disabled} readOnly={readOnly} locale={locale} />
      {name && <input type="hidden" name={name} value={value ?? ""} disabled={disabled} />}
    </Box>
  );
}

/** A time of the day. */
export function TimeField({ label, value, onChange, step, hour12, disabled = false, readOnly = false, name, locale, className, style }: TimeFieldProps) {
  const field = useField({ "aria-label": label });
  const invalid = Boolean(field["aria-invalid"]);
  return (
    <Box label={label} disabled={disabled} invalid={invalid} fixed={readOnly} className={className} style={style}>
      <Parts kind="time" value={value} onChange={onChange} label={label} labelId={field["aria-labelledby"]} id={field.id} invalid={invalid} disabled={disabled} readOnly={readOnly} locale={locale} step={step} hour12={hour12} />
      {name && <input type="hidden" name={name} value={value ?? ""} disabled={disabled} />}
    </Box>
  );
}

export interface DatePickerProps extends DateFieldProps {
  /** Days that cannot be chosen. */
  readonly isDisabled?: (day: Day) => boolean;
}
/** A date to type, or to find in a calendar. */
export function DatePicker({ label, value, onChange, min, max, isDisabled, disabled = false, readOnly = false, name, locale, className, style }: DatePickerProps) {
  const field = useField({ "aria-label": label });
  const invalid = Boolean(field["aria-invalid"]) || outside(value, min, max) || Boolean(value && isDisabled?.(value));
  const limits = { ...(min && { min }), ...(max && { max }), ...(isDisabled && { isDisabled }), ...(locale && { locale }) };
  return (
    <Box
      label={label} disabled={disabled} invalid={invalid} fixed={readOnly} className={className} style={style}
      end={
        <Popover label="Choose a date" placement={{ align: "end", gap: 6 }} trigger={(p) => <IconButton {...p} label="Choose a date" tooltip={false} size="sm" disabled={disabled || readOnly}><CalendarIcon /></IconButton>}>
          {(close) => <Calendar autoFocus value={value} onChange={(v) => { onChange(v); close(); }} {...limits} />}
        </Popover>
      }
    >
      <Parts kind="date" value={value} onChange={onChange} label={label} labelId={field["aria-labelledby"]} id={field.id} invalid={invalid} disabled={disabled} readOnly={readOnly} locale={locale} />
      {name && <input type="hidden" name={name} value={value ?? ""} disabled={disabled} />}
    </Box>
  );
}

export interface DateRangePickerProps extends Omit<DatePickerProps, "value" | "onChange" | "name"> {
  readonly value: DayRange;
  readonly onChange: (value: DayRange) => void;
  /** What the two ends are called. */
  readonly ends?: readonly [string, string];
  /** Ranges people ask for often: "This week". */
  readonly presets?: readonly { readonly label: string; readonly value: DayRange }[];
  /** Sends both ends with a form, under these names. */
  readonly names?: readonly [string, string];
}
/** From one day to another, typed or drawn over the calendar. */
export function DateRangePicker({ label, value, onChange, min, max, isDisabled, ends = ["From", "To"], presets, disabled = false, readOnly = false, names, locale, className, style }: DateRangePickerProps) {
  const field = useField({ "aria-label": label });
  const wide = useMedia("(min-width: 700px)");
  const box = useRef<HTMLSpanElement>(null);
  const backwards = value.from !== null && value.to !== null && value.to < value.from;
  const invalid = Boolean(field["aria-invalid"]) || backwards || outside(value.from, min, max) || outside(value.to, min, max);
  const limits = { ...(min && { min }), ...(max && { max }), ...(isDisabled && { isDisabled }), ...(locale && { locale }) };
  /** The arrow keys go on from one date into the other. */
  const hop = (to: number, which: "first" | "last") => {
    const all = [...(box.current?.children[to]?.querySelectorAll<HTMLInputElement>("input") ?? [])];
    (which === "first" ? all[0] : all.at(-1))?.focus();
  };
  const parts = { kind: "date" as const, invalid, disabled, readOnly, locale };
  return (
    <Box
      label={label} disabled={disabled} invalid={invalid} fixed={readOnly} className={className} style={style}
      end={
        <Popover label="Choose the days" placement={{ align: "end", gap: 6 }} {...baseStyle({ maxW: "calc(100vw - 16px)" })} trigger={(p) => <IconButton {...p} label="Choose the days" tooltip={false} size="sm" disabled={disabled || readOnly}><CalendarIcon /></IconButton>}>
          {(close) => (
            <div {...baseStyle({ display: "flex", flexDirection: { default: "column", md: "row" }, gap: 16 })}>
              {presets && (
                <div role="group" aria-label="Often used" {...baseStyle({ display: "flex", flexDirection: { default: "row", md: "column" }, flexWrap: "wrap", alignItems: "stretch", gap: 2, pe: { default: 0, md: 16 }, borderE: { default: "none", md: "line" } })}>
                  {presets.map((p) => {
                    const here = p.value.from === value.from && p.value.to === value.to;
                    return <Button key={p.label} variant="quiet" size="sm" aria-pressed={here} onClick={() => { onChange(p.value); close(); }} {...baseStyle({ justifyContent: "flex-start" })}>{p.label}</Button>;
                  })}
                </div>
              )}
              <Calendar autoFocus range months={wide ? 2 : 1} value={value} onChange={(v) => { onChange(v); close(); }} {...limits} />
            </div>
          )}
        </Popover>
      }
    >
      <span ref={box} {...baseStyle({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, minW: 0 })}>
        <Parts {...parts} value={value.from} onChange={(from) => onChange({ ...value, from })} label={ends[0]} labelId={field["aria-labelledby"]} id={field.id} onLeave={(way) => way > 0 && hop(2, "first")} />
        <span aria-hidden="true" {...baseStyle({ color: "ink-tertiary" })}>–</span>
        <Parts {...parts} value={value.to} onChange={(to) => onChange({ ...value, to })} label={ends[1]} labelId={field["aria-labelledby"]} onLeave={(way) => way < 0 && hop(0, "last")} />
      </span>
      {names && ([value.from, value.to] as const).map((v, i) => <input key={i} type="hidden" name={names[i]!} value={v ?? ""} disabled={disabled} />)}
    </Box>
  );
}
