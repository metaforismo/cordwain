import { useId, useState } from "react";
import { baseStyle, type Classes } from "../style";
import { useCalendar, type CalendarOptions, type DayRange } from "../logic/calendar";
import { addMonths, dateOf, monthOf, weeksOf, wordsFor, type Day } from "../logic/date";
import { EndIcon, StartIcon } from "./icons";
import { IconButton } from "./icon-button";
import { focusRing, hidden, sewn } from "./look";

interface Common extends Classes {
  /** The name, when nothing around it gives one. */
  readonly label?: string;
  readonly min?: Day;
  readonly max?: Day;
  /** Days that cannot be chosen: closed, or taken. */
  readonly isDisabled?: (day: Day) => boolean;
  /** In a layer that opens: the focus goes to the chosen day. */
  readonly autoFocus?: boolean;
  /** How many months are side by side. Default 1. */
  readonly months?: 1 | 2;
  /** Default: the language of the page. */
  readonly locale?: string;
}
export type CalendarProps = Common &
  (
    | { /** Asks for a first and a last day. */ readonly range?: false; /** "2026-06-03". */ readonly value: Day | null; readonly onChange: (value: Day) => void }
    | { readonly range: true; readonly value: DayRange; readonly onChange: (value: DayRange) => void }
  );

const cellSize = { default: 36, touch: 44 } as const;

/** Some languages write months small. At the head of a calendar they begin a line. */
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Days to choose one from, or the first and the last of several. */
export function Calendar(props: CalendarProps) {
  const { label = "Calendar", months = 1, className, style, min, max, isDisabled, locale, autoFocus = false } = props;
  const options: CalendarOptions = {
    ends: props.range ? [props.value.from, props.value.to] : [props.value, props.value],
    range: props.range ?? false,
    onChange: (from, to) => (props.range ? props.onChange({ from, to }) : props.onChange(from)),
    min, max, isDisabled, locale, months,
  };
  const calendar = useCalendar(options);
  const [years, setYears] = useState(false);
  const { month } = calendar;
  const id = useId();
  const title = Array.from({ length: months }, (_, i) => capital(wordsFor(addMonths(`${month}-01`, i), calendar.locale, { month: "long", year: "numeric" })));
  const [a, b] = calendar.shown;
  return (
    <div {...calendar.rootProps} role="group" aria-label={label} {...baseStyle({ position: "relative", w: "fit-content", maxW: "calc(100% + 12px)", userSelect: "none", overflow: "clip", p: 6, m: -6 }, { className, style })}>
      <div {...baseStyle({ display: "flex", alignItems: "center", gap: 4, h: { default: 36, touch: 44 }, mb: 4 })}>
        <IconButton label={years ? "Year before" : "Month before"} tooltip={false} disabled={!calendar.canGo(years ? -12 : -1)} onClick={() => calendar.turn(years ? -12 : -1)}><StartIcon /></IconButton>
        <div {...baseStyle({ grow: 1, display: "flex", justifyContent: "space-around", minW: 0 })}>
          {title.map((t, i) => (
            <button
              key={i} type="button" aria-expanded={years} aria-label={`${t}, choose a month`} onClick={() => setYears(!years)}
              {...baseStyle(focusRing, { m: 0, px: 10, py: 4, border: 0, r: "sm", bg: { default: "transparent", hover: "control" }, font: "display", text: "strong", fontSize: 16, color: "ink", cursor: "pointer", truncate: true})}
            >
              {years ? month.slice(0, 4) : t}
            </button>
          )).slice(0, years ? 1 : months)}
        </div>
        <IconButton label={years ? "Next year" : "Next month"} tooltip={false} disabled={!calendar.canGo(years ? 12 : 1)} onClick={() => calendar.turn(years ? 12 : 1)}><EndIcon /></IconButton>
      </div>
      <div role="status" {...hidden}>{title.join(", ")}</div>
      {years ? (
        <Months month={month} min={min} max={max} locale={calendar.locale} onChoose={(m) => { calendar.show(m); setYears(false); }} />
      ) : (
        <div {...calendar.paneProps} {...baseStyle({ display: "flex", flexWrap: "wrap", gap: 24, touchAction: "pan-y" })}>
          {title.map((t, i) => (
            <table key={i} role="grid" aria-label={t} aria-multiselectable={props.range || undefined} {...baseStyle({ borderCollapse: "collapse", borderSpacing: 0 })}>
              <thead>
                <tr>
                  {Array.from({ length: 7 }, (_, d) => {
                    // The first of January 2023 was a Sunday.
                    const day = `2023-01-0${((calendar.first + d) % 7) + 1}`;
                    return <th key={d} scope="col" abbr={wordsFor(day, calendar.locale, { weekday: "long" })} {...baseStyle({ w: cellSize, h: 28, p: 0, text: "caption", color: "ink-tertiary", textAlign: "center" })}>{wordsFor(day, calendar.locale, { weekday: "narrow" })}</th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {weeksOf(monthOf(addMonths(`${month}-01`, i)), calendar.first).map((week, w) => (
                  <tr key={w}>
                    {week.map((day, d) => {
                      if (!day) return <td key={d} {...baseStyle({ w: cellSize, h: cellSize, p: 0 })} />;
                      const end = day === a || day === b;
                      const between = a !== null && b !== null && a !== b && day >= a && day <= b;
                      const off = calendar.isOff(day);
                      return (
                        <td
                          key={d} role="gridcell" aria-selected={end || between}
                          {...baseStyle(
                            { position: "relative", w: cellSize, h: cellSize, p: 0, textAlign: "center" },
                            between && {
                              "::before": { content: '""', position: "absolute", insetY: 2, start: day === a ? "50%" : 0, end: day === b ? "50%" : 0, bg: "selected", r: d === 0 ? { default: "$radius-md 0 0 $radius-md", rtl: "0 $radius-md $radius-md 0" } : d === 6 ? { default: "0 $radius-md $radius-md 0", rtl: "$radius-md 0 0 $radius-md" } : 0 },
                            },
                          )}
                        >
                          {between && <span aria-hidden="true" {...baseStyle(sewn, { position: "absolute", bottom: 2, h: "$width-seam", start: day === a ? "50%" : d === 0 ? "calc($radius-md / 2)" : 0, end: day === b ? "50%" : d === 6 ? "calc($radius-md / 2)" : 0, z: 1 })} />}
                          <button
                            {...calendar.dayProps(day)}
                            data-autofocus={(autoFocus && day === calendar.at) || undefined}
                            aria-label={wordsFor(day, calendar.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                            {...baseStyle(focusRing, {
                              position: "relative", display: "grid", placeItems: "center", w: "100%", h: "calc(100% - 4px)", my: 2, mx: 0, p: 0, border: { default: 0, forcedColors: end ? "2px accent" : 0 }, r: "md", font: "inherit", text: "body", fontVariantNumeric: "tabular-nums",
                              bg: end ? { default: "accent", forcedColors: "overlay" } : { default: "transparent", hover: off ? "transparent" : between ? "transparent" : "control" }, color: end ? { default: "on-accent", forcedColors: "ink" } : off ? "ink-tertiary" : "ink", fontWeight: end || day === calendar.now ? 640 : 420,
                              textDecoration: off ? "line-through" : "none", opacity: off ? 0.55 : 1, cursor: off ? "not-allowed" : "pointer", outlineOffset: { focus: 1 }, z: { default: 2, focus: 3 }, touchAction: "pan-y",
                            })}
                          >
                            {dateOf(day).getUTCDate().toLocaleString(calendar.locale)}
                            {/* Today: two stitches under it. */}
                            {day === calendar.now && <span aria-hidden="true" {...baseStyle(sewn, { position: "absolute", bottom: 4, w: 15, h: "$width-seam" })} />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      )}
      <p id={id} {...hidden} aria-live="polite">{calendar.begun ? "Now choose the last day." : ""}</p>
    </div>
  );
}

/** The twelve months of a year, for a jump further than a few presses. */
function Months({ month, min, max, locale, onChoose }: { readonly month: string; readonly min: Day | undefined; readonly max: Day | undefined; readonly locale: string | undefined; readonly onChoose: (month: string) => void }) {
  const year = month.slice(0, 4);
  return (
    <div {...baseStyle({ display: "grid", columns: "repeat(3, minmax(0, 1fr))", gap: 6, minW: 252, py: 8 })}>
      {Array.from({ length: 12 }, (_, i) => {
        const m = `${year}-${String(i + 1).padStart(2, "0")}`;
        const here = m === month;
        return (
          <button
            key={m} type="button" aria-pressed={here} disabled={(min !== undefined && m < monthOf(min)) || (max !== undefined && m > monthOf(max))} onClick={() => onChoose(m)}
            {...baseStyle(focusRing, { position: "relative", h: { default: 48, touch: 54 }, m: 0, p: 0, border: 0, r: "md", bg: { default: "transparent", hover: "control" }, font: "inherit", text: "body", color: here ? "ink" : "ink-secondary", fontWeight: here ? 600 : 420, cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.4 } })}
          >
            {wordsFor(`${m}-01`, locale, { month: "short" })}
            {here && <span aria-hidden="true" {...baseStyle(sewn, { position: "absolute", bottom: 9, start: "calc(50% - 12px)", w: 24, h: "$width-seam" })} />}
          </button>
        );
      })}
    </div>
  );
}
