/** Days without a time and without a time zone, as "2026-06-03". They sort as text, travel in a form and mean the same day everywhere. */

export type Day = string;

const LONGEST = 9999;
const two = (n: number) => String(n).padStart(2, "0");
/** Null when there is no such day. */
export function dayOf(year: number, month: number, day: number): Day | null {
  if (!Number.isInteger(year) || year < 1 || year > LONGEST) return null;
  const at = new Date(0);
  at.setUTCFullYear(year, month - 1, day);
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? write(at) : null;
}
const write = (at: Date): Day => `${String(at.getUTCFullYear()).padStart(4, "0")}-${two(at.getUTCMonth() + 1)}-${two(at.getUTCDate())}`;
/** Year, month and day of a day that is written right. */
export function readDay(text: string | null | undefined): { readonly year: number; readonly month: number; readonly day: number } | null {
  const found = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text ?? "");
  if (!found) return null;
  const [year, month, day] = [Number(found[1]), Number(found[2]), Number(found[3])];
  return dayOf(year, month, day) ? { year, month, day } : null;
}
export const dateOf = (day: Day): Date => new Date(`${day}T00:00:00Z`);

export const today = (now = new Date()): Day => `${String(now.getFullYear()).padStart(4, "0")}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
const inside = (at: Date, otherwise: Day): Day => (at.getUTCFullYear() >= 1 && at.getUTCFullYear() <= LONGEST ? write(at) : otherwise);

export function addDays(day: Day, by: number): Day {
  const at = dateOf(day);
  at.setUTCDate(at.getUTCDate() + by);
  return inside(at, day);
}
/** The same day of another month, or its last one when it is shorter. */
export function addMonths(day: Day, by: number): Day {
  const at = dateOf(day);
  const date = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() + by);
  at.setUTCDate(Math.min(date, daysIn(at.getUTCFullYear(), at.getUTCMonth() + 1)));
  return inside(at, day);
}
export const daysIn = (year: number, month: number): number => {
  const at = new Date(0);
  at.setUTCFullYear(year, month, 0);
  return at.getUTCDate();
};
export const monthOf = (day: Day): string => day.slice(0, 7);
/** Months from one to the other. */
export const monthsBetween = (a: Day, b: Day): number => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
export const clampDay = (day: Day, min?: Day, max?: Day): Day => (min && day < min ? min : max && day > max ? max : day);

/** The language of the page comes before that of the browser, or one sentence would be in two languages. */
export const pageLocale = (): string | undefined => (typeof document === "undefined" ? undefined : document.documentElement.lang || undefined);

/** 0 is Sunday. */
export function firstWeekday(locale: string | undefined): number {
  try {
    const at = new Intl.Locale(locale ?? navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    return ((at.getWeekInfo?.() ?? at.weekInfo)?.firstDay ?? 1) % 7;
  } catch {
    return 1;
  }
}
export const weekdayOf = (day: Day): number => dateOf(day).getUTCDay();
/** Six weeks, so that every month is as tall as the others. Days of other months are null. */
export function weeksOf(month: string, first: number): readonly (readonly (Day | null)[])[] {
  const start = `${month}-01`;
  const lead = (weekdayOf(start) - first + 7) % 7;
  const count = daysIn(Number(month.slice(0, 4)), Number(month.slice(5, 7)));
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const n = w * 7 + d - lead + 1;
    return n >= 1 && n <= count ? `${month}-${two(n)}` : null;
  }));
}
export const wordsFor = (day: Day, locale: string | undefined, options: Intl.DateTimeFormatOptions): string => dateOf(day).toLocaleDateString(locale, { ...options, timeZone: "UTC" });
