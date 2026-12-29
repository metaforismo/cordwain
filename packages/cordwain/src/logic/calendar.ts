import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { addDays, addMonths, clampDay, firstWeekday, monthOf, monthsBetween, pageLocale, today, weekdayOf, type Day } from "./date";
import { isRtl } from "./dom";
import { useDrag } from "./drag";
import { Spring } from "./spring";

export interface DayRange {
  readonly from: Day | null;
  readonly to: Day | null;
}
export interface CalendarOptions {
  /** The days that are chosen: none, one, or the two ends of a range. */
  readonly ends: readonly [Day | null, Day | null];
  /** With a range, two days are asked for: with two presses, or with one pull from the first to the last. */
  readonly range: boolean;
  readonly onChange: (from: Day, to: Day) => void;
  readonly min?: Day | undefined;
  readonly max?: Day | undefined;
  readonly isDisabled?: ((day: Day) => boolean) | undefined;
  readonly locale?: string | undefined;
  /** How many months are side by side. */
  readonly months: number;
}

/** Which month is shown, which day the arrow keys are on, and choosing. */
export function useCalendar({ ends, range, onChange, min, max, isDisabled, locale = pageLocale(), months }: CalendarOptions) {
  const now = today();
  const [at, setAt] = useState(() => clampDay(ends[0] ?? now, min, max));
  const [month, setMonth] = useState(() => monthOf(at));
  /** The first end, while the other one is still to come. */
  const [begun, setBegun] = useState<Day | null>(null);
  const [over, setOver] = useState<Day | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const pulled = useRef<Day | null>(null);
  const first = firstWeekday(locale);

  // A choice made elsewhere, by typing for example, is shown.
  const [was, setWas] = useState(ends[0]);
  if (was !== ends[0]) {
    setWas(ends[0]);
    if (ends[0]) {
      setAt(ends[0]);
      const off = monthsBetween(`${month}-01`, ends[0]);
      if (off < 0 || off >= months) setMonth(monthOf(ends[0]));
    }
  }
  const go = (day: Day) => {
    const to = clampDay(day, min, max);
    setAt(to);
    if (range && begun) setOver(to);
    const off = monthsBetween(`${month}-01`, to);
    if (off < 0) setMonth(monthOf(to));
    else if (off >= months) setMonth(monthOf(addMonths(to, 1 - months)));
    moved.current = true;
  };
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    root.current?.querySelector<HTMLElement>(`[data-day="${at}"]`)?.focus({ preventScroll: true });
  }, [at, month]);

  const canGo = (by: number) => {
    const to = addMonths(`${month}-01`, by > 0 ? by + months - 1 : by);
    return by < 0 ? !min || monthOf(to) >= monthOf(min) : !max || monthOf(to) <= monthOf(max);
  };
  /** Shows a month, and takes the day of the arrow keys along into it. */
  const show = (to: string) => {
    setMonth(to);
    const away = monthsBetween(`${to}-01`, at);
    if (away < 0 || away >= months) setAt(clampDay(addMonths(at, -away), min, max));
  };
  const turn = (by: number) => {
    if (canGo(by)) show(monthOf(addMonths(`${month}-01`, by)));
  };
  const off = (day: Day) => (min !== undefined && day < min) || (max !== undefined && day > max) || (isDisabled?.(day) ?? false);
  const pick = (day: Day) => {
    if (off(day)) return;
    setAt(day);
    if (!range) return onChange(day, day);
    if (begun === null) {
      setBegun(day);
      setOver(day);
      return undefined;
    }
    setBegun(null);
    setOver(null);
    return begun <= day ? onChange(begun, day) : onChange(day, begun);
  };

  // A finger takes the month along. A mouse has the arrows.
  const spring = useRef<Spring>(null);
  const slide = () => (spring.current ??= new Spring(0, (x) => {
    if (!pane.current) return;
    pane.current.style.translate = x ? `${x}px` : "";
    pane.current.style.opacity = x ? String(Math.max(0.15, 1 - Math.abs(x) / 260)) : "";
  }));
  const drag = useDrag({
    threshold: 10,
    late: true,
    onStart: (e) => e.pointerType !== "mouse",
    onMove: ({ dx }) => slide().set(canGo(dx > 0 !== isRtl(root.current) ? -1 : 1) ? dx : dx / 4),
    onEnd: ({ dx, vx, cancelled }) => {
      const by = dx > 0 !== isRtl(root.current) ? -1 : 1;
      if (cancelled || !canGo(by) || Math.abs(dx + vx * 0.15) < 90) return slide().to(0, { velocity: vx });
      turn(by);
      slide().set(-Math.sign(dx) * 120);
      return slide().to(0, { velocity: vx / 3 });
    },
  });

  const shown: readonly [Day | null, Day | null] = begun ? (over !== null && over < begun ? [over, begun] : [begun, over]) : ends;
  return {
    at, month, turn, canGo, first, locale, now, begun, show, shown,
    rootProps: { ref: root, onPointerLeave: () => begun && setOver(begun) } as const,
    paneProps: { ref: pane, onPointerDown: drag.onPointerDown } as const,
    isOff: off,
    dayProps: (day: Day) => ({
      type: "button" as const,
      "data-day": day,
      tabIndex: day === at ? 0 : -1,
      "aria-disabled": off(day) || undefined,
      "aria-current": day === now ? ("date" as const) : undefined,
      // With one end chosen, Escape takes that back and does not close what the calendar is in.
      "data-takes-escape": begun ? "" : undefined,
      onPointerDown: (e: PointerEvent) => {
        if (!range || e.pointerType !== "mouse" || e.button !== 0 || begun || off(day)) return;
        pulled.current = day;
        setBegun(day);
        setOver(day);
      },
      onPointerEnter: (e: PointerEvent) => {
        if (range && begun && e.pointerType === "mouse") setOver(day);
      },
      onPointerUp: (e: PointerEvent) => {
        if (e.pointerType === "mouse" && pulled.current && pulled.current !== day) {
          pulled.current = null;
          pick(day);
        }
      },
      onClick: () => {
        // The press that began it already did its work.
        if (pulled.current === day) {
          pulled.current = null;
          setAt(day);
        } else pick(day);
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const on = isRtl(root.current) ? "ArrowLeft" : "ArrowRight";
        const back = isRtl(root.current) ? "ArrowRight" : "ArrowLeft";
        const inWeek = (weekdayOf(at) - first + 7) % 7;
        if (e.key === on) go(addDays(at, 1));
        else if (e.key === back) go(addDays(at, -1));
        else if (e.key === "ArrowDown") go(addDays(at, 7));
        else if (e.key === "ArrowUp") go(addDays(at, -7));
        else if (e.key === "Home") go(addDays(at, -inWeek));
        else if (e.key === "End") go(addDays(at, 6 - inWeek));
        else if (e.key === "PageDown") go(addMonths(at, e.shiftKey ? 12 : 1));
        else if (e.key === "PageUp") go(addMonths(at, e.shiftKey ? -12 : -1));
        else if (e.key === "Escape" && begun) {
          setBegun(null);
          setOver(null);
        } else return;
        e.preventDefault();
        e.stopPropagation();
      },
    }),
  };
}
