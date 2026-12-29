import { expect, test } from "bun:test";
import { addDays, addMonths, clampDay, dayOf, daysIn, firstWeekday, monthsBetween, readDay, today, weeksOf } from "./date";
import { piecesOf, readTime } from "./segments";

test("a day that does not exist is no day", () => {
  expect(dayOf(2026, 2, 29)).toBeNull();
  expect(dayOf(2028, 2, 29)).toBe("2028-02-29");
  for (const text of ["2026-13-01", "2026-00-10", "2026-6-3", "2026-02-30", "", "tomorrow", "2026-06-03T10:00", null, undefined]) expect(readDay(text)).toBeNull();
  expect(readDay("2026-06-03")).toEqual({ year: 2026, month: 6, day: 3 });
});
test("counts over the ends of months and years, and through a change of clocks", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2026-01-15", -13)).toBe("2024-12-15");
  expect(daysIn(2100, 2)).toBe(28);
  expect(monthsBetween("2026-11-30", "2027-02-01")).toBe(3);
  expect(clampDay("2026-06-03", "2026-07-01")).toBe("2026-07-01");
  expect(today(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
test("a month is six weeks, from the first day of the week of the language", () => {
  const weeks = weeksOf("2026-08", 1);
  expect(weeks.length).toBe(6);
  expect(weeks[0]).toEqual([null, null, null, null, null, "2026-08-01", "2026-08-02"]);
  expect(weeks[5]![0]).toBe("2026-08-31");
  expect([firstWeekday("en-US"), firstWeekday("it"), firstWeekday("ar-EG")]).toEqual([0, 1, 6]);
});
test("the parts come in the order of the language", () => {
  const order = (kind: "date" | "time", locale: string, half?: boolean) => piecesOf(kind, locale, half).map((p) => (typeof p === "string" ? p : p.part)).join("");
  expect(order("date", "en-US")).toBe("month/day/year");
  expect(order("date", "it")).toBe("day/month/year");
  expect(order("date", "sv")).toBe("year-month-day");
  expect(order("time", "it")).toBe("hour:minute");
  expect(order("time", "en-US")).toContain("dayPeriod");
  expect(order("time", "en-US", false)).toBe("hour:minute");
});
test("noon and midnight, counted to twelve twice", () => {
  expect(readTime("00:05", true)).toEqual({ hour: 12, minute: 5, dayPeriod: 0 });
  expect(readTime("12:00", true)).toEqual({ hour: 12, minute: 0, dayPeriod: 1 });
  expect(readTime("23:59", false)).toEqual({ hour: 23, minute: 59 });
  expect(readTime("24:00", false)).toEqual({});
});
