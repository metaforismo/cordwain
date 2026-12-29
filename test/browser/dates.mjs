import { count, focused, is, isGone, isShown, log, test } from "./tools.mjs";

const day = (p) => p.run(() => document.activeElement.getAttribute("data-day"));
const press = (d) => `css:[data-day="${d}"]`;
const typed = (p, name) => p.run((name) => [...document.querySelector(`[role=group]:is([aria-label="${name}"],[aria-labelledby="${[...document.querySelectorAll("label")].find((l) => l.textContent.trim() === name)?.id}"])`).querySelectorAll("input[role=spinbutton]")].map((i) => i.value || i.placeholder).join(" "), name);
const part = (field, name) => `css:form > :nth-child(${field}) [aria-label="${name}"]`;
const chosen = (p) => p.run(() => [...document.querySelectorAll("[role=gridcell][aria-selected=true] button")].map((b) => b.dataset.day));

export const calendar = [
  test("calendar: one stop for Tab, and the keys go by day, week, month and year", async (open) => {
    const p = await open("calendar");
    await p.click("Before");
    await p.key("Tab", { times: 4 });
    is(await day(p), "2026-06-17");
    const says = await p.ax(press("2026-06-17"));
    is(says.name, "Wednesday, June 17, 2026");
    await p.key("ArrowRight");
    await p.key("ArrowDown");
    is(await day(p), "2026-06-25");
    await p.key("Home");
    is(await day(p), "2026-06-21");
    await p.key("End");
    await p.key("ArrowDown");
    is(await day(p), "2026-07-04");
    await isShown(p, "July 2026, choose a month");
    await p.key("PageDown");
    is(await day(p), "2026-08-04");
    await p.key("Shift+PageDown");
    is(await day(p), "2027-08-04");
    // It stops at the last day there is.
    await p.key("PageDown");
    is(await day(p), "2027-08-20");
    await p.key("Tab");
    await focused(p, "After");
    is(await log(p), []);
  }),
  test("calendar: a day that is closed can be reached and not chosen", async (open) => {
    const p = await open("calendar");
    await p.click(press("2026-06-21"));
    is(await log(p), []);
    is((await p.ax(press("2026-06-21"))).disabled, true);
    await p.click(press("2026-06-22"));
    is(await log(p), ["day 2026-06-22"]);
    is(await chosen(p), ["2026-06-22"]);
  }),
  test("calendar: from right to left the arrows go the way they point", async (open) => {
    const p = await open("calendar", { rtl: true });
    await p.click(press("2026-06-17"));
    await p.key("ArrowLeft");
    is(await day(p), "2026-06-18");
    const [a, b] = [await p.find(press("2026-06-17")), await p.find(press("2026-06-18"))];
    is(b.x < a.x, true);
  }),
  test("calendar: another month of another year in three presses, no further than allowed", async (open) => {
    const p = await open("calendar");
    await p.click("June 2026, choose a month");
    is(await p.run(() => [...document.querySelectorAll("button[aria-pressed]:disabled")].map((b) => b.textContent)), ["Jan", "Feb", "Mar", "Apr"]);
    await p.click("Next year");
    await p.click("Mar");
    await isShown(p, press("2027-03-31"));
    is(await count(p, "[data-day]"), 31);
    is(await count(p, "[data-day][tabindex='0']"), 1);
  }),
  test("calendar: a finger takes the month along, and lets go of it", async (open) => {
    const p = await open("calendar", { touch: true });
    const at = await p.find(press("2026-06-17"));
    is(at.height >= 40 && at.width >= 44, true);
    await p.swipe({ x: at.x, y: at.y }, { x: at.x - 160, y: at.y });
    await isShown(p, press("2026-07-31"));
    await p.sleep(400);
    const back = await p.find(press("2026-07-15"));
    // A little is not enough, and nothing is chosen on the way.
    await p.swipe({ x: back.x, y: back.y }, { x: back.x + 30, y: back.y }, { hold: 150, ms: 300 });
    await p.sleep(300);
    await isShown(p, press("2026-07-31"));
    is(await log(p), []);
    await p.tap(press("2026-07-15"));
    is(await log(p), ["day 2026-07-15"]);
  }),
  test("calendar range: two presses in any order, one pull, and Escape takes the first back", async (open) => {
    const p = await open("range");
    // Today is long past the last day, so the last month is the one that is shown.
    await p.click("Month before");
    await p.click(press("2026-06-18"));
    await p.hover(press("2026-06-16"));
    is(await chosen(p), ["2026-06-16", "2026-06-17", "2026-06-18"]);
    await p.click(press("2026-06-15"));
    is(await log(p), ["range 2026-06-15 2026-06-18"]);
    await p.hover(press("2026-06-22"));
    await p.down();
    await p.hover(press("2026-06-25"));
    await p.up();
    is(await log(p), ["range 2026-06-22 2026-06-25"]);
    await p.key("Tab");
    await p.click(press("2026-06-02"));
    await p.key("ArrowDown");
    is(await chosen(p), ["2026-06-02", "2026-06-03", "2026-06-04", "2026-06-05", "2026-06-06", "2026-06-07", "2026-06-08", "2026-06-09"]);
    await p.key("Escape");
    is((await chosen(p)).length, 4);
    is(await log(p), []);
    await p.key("Enter");
    await p.key("ArrowRight");
    await p.key("Enter");
    is(await log(p), ["range 2026-06-09 2026-06-10"]);
  }),
];

export const fields = [
  test("date field: digits run on from part to part, in the order of the language", async (open) => {
    const p = await open("dates");
    await p.click(part(1, "Day"));
    await p.type("342028");
    is(await typed(p, "Born"), "03 04 2028");
    // A year is only said when it is whole.
    is(await log(p), ["born 2028-04-03"]);
    // Past the last day: it is said, not changed.
    is(await p.run(() => document.querySelector("form [role=group]").getAttribute("aria-invalid")), "true");
    await p.key("ArrowLeft");
    await p.key("ArrowUp");
    is(await typed(p, "Born"), "03 05 2028");
    const month = await p.ax(part(1, "Month"));
    is([month.role, month.name, month.valuetext], ["spinbutton", "Month Born", "May"]);
    await p.key("Backspace");
    is((await log(p)).at(-1), "born ");
    is(await typed(p, "Born"), "03 mm 2028");
    await p.key("Backspace");
    await focused(p, "Day");
  }),
  test("date field: two digits are a year of this century, and the 31st ends with its month", async (open) => {
    const p = await open("dates");
    await p.click(part(1, "Day"));
    await p.type("31/2/26");
    await p.key("Enter");
    is(await log(p), ["born 2026-02-28", "sent 2026-02-28"]);
    is(await typed(p, "Born"), "28 02 2026");
  }),
  test("date field: a pasted date is read, and nonsense is not", async (open) => {
    const p = await open("dates");
    await p.click(part(1, "Day"));
    const paste = (text) => p.run((text) => { const d = new DataTransfer(); d.setData("text", text); document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); }, text);
    await paste("next week");
    is(await log(p), []);
    await paste("9.11.2025");
    is(await log(p), ["born 2025-11-09"]);
    await paste("2024-02-29");
    is(await log(p), ["born 2024-02-29"]);
  }),
  test("time field: goes round, by its step, and through noon", async (open) => {
    const p = await open("dates");
    await p.click(part(2, "Minute"));
    await p.key("ArrowUp", { times: 2 });
    is(await log(p), ["at 14:45", "at 14:00"]);
    await p.key("ArrowLeft");
    await p.type("7");
    is(await log(p), ["at 07:00"]);
    is(await typed(p, "Alarm"), "12 15 AM");
    await p.click("Morning or afternoon, Alarm");
    await p.key("p");
    is(await log(p), ["alarm 12:15"]);
  }),
  test("date field: one that is fixed can be read part by part and not changed", async (open) => {
    const p = await open("dates");
    await p.click("Day, Fixed");
    await p.key("ArrowUp");
    await p.key("9");
    await p.key("Backspace");
    await p.key("ArrowRight");
    await focused(p, "Month, Fixed");
    is(await log(p), []);
    is(await typed(p, "Fixed"), "03 06 2026");
  }),
];

export const pickers = [
  test("date picker: opens on the day it has, closes only itself, and goes back to its button", async (open) => {
    const p = await open("datepickers");
    await p.click("Order");
    await p.click("Choose a date");
    await p.until(() => document.activeElement.dataset.day === "2026-06-17");
    await p.key("Escape");
    await isGone(p, press("2026-06-17"));
    await focused(p, "Choose a date");
    await p.key("Enter");
    await p.until(() => document.activeElement.dataset.day === "2026-06-17");
    await p.key("ArrowRight");
    await p.key("Enter");
    is(await log(p), ["collect 2026-06-18"]);
    await focused(p, "Choose a date");
    is(await typed(p, "Collect"), "18 06 2026");
  }),
  test("date range picker: one run of parts, two months, and Escape first takes back what was begun", async (open) => {
    const p = await open("datepickers");
    await p.click("Order");
    await p.click("Year, From");
    await p.key("ArrowRight");
    await focused(p, "Day, To");
    await p.click("Choose the days");
    await p.until(() => document.activeElement.dataset.day === "2026-06-10");
    is(await count(p, "[role=grid]"), 2);
    await p.key("Enter");
    await p.key("ArrowDown");
    await p.key("Escape");
    is(await chosen(p), ["2026-06-10", "2026-06-11", "2026-06-12"]);
    await p.key("Escape");
    await focused(p, "Choose the days");
    await p.key("Enter");
    await p.click("All June");
    is(await log(p), ["away 2026-06-01 2026-06-30"]);
    await isGone(p, "All June");
  }),
];
