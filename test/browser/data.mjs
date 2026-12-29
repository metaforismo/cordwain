import assert from "node:assert/strict";
import { count, focused, is, isGone, isShown, log, test } from "./tools.mjs";

/** The cell the arrow keys are on, as text. */
const here = (p) => p.run(() => document.getElementById(document.querySelector("[role=grid]").getAttribute("aria-activedescendant"))?.textContent ?? null);
const names = (p) => p.run(() => [...document.querySelectorAll('[role=rowgroup] [role=row] [data-col="0"]')].map((e) => [e.parentElement.ariaRowIndex, e.textContent]).sort((a, b) => a[0] - b[0]).map((e) => e[1]));
const header = (p, name) => p.run((name) => [...document.querySelectorAll("[role=columnheader]")].find((e) => e.textContent.startsWith(name)).getAttribute("aria-sort"), name);

export const table = [
  test("data table: one stop for Tab, arrows go from cell to cell, Enter opens", async (open) => {
    const p = await open("few");
    await p.key("Tab", { times: 2 });
    await focused(p, "Pairs");
    await p.key("ArrowRight");
    is(await here(p), "Pair 0");
    await p.key("ArrowDown");
    is(await here(p), "Pair 7");
    await p.key("Enter");
    is(await log(p), ["open p1"]);
    await p.key("End");
    is(await here(p), "Send");
    // What is in a cell is reached with Enter, and Escape comes back.
    await p.key("Enter");
    await focused(p, "Send");
    await p.key("Enter");
    is(await log(p), ["send p1"]);
    await p.key("Escape");
    await focused(p, "Pairs");
    await p.key("Tab");
    await focused(p, "After");
    const grid = await p.ax("css:[role=grid]");
    is([grid.role, grid.name], ["grid", "Pairs"]);
  }),
  test("data table: the keys keep the cell in sight beside what is pinned", async (open) => {
    const p = await open("few");
    await p.key("Tab", { times: 2 });
    await p.key("End");
    const seen = () => p.run(() => {
      const box = document.querySelector("[role=grid]").getBoundingClientRect();
      const cell = document.getElementById(document.querySelector("[role=grid]").getAttribute("aria-activedescendant")).getBoundingClientRect();
      const name = document.querySelector('[data-col="0"]').getBoundingClientRect();
      return cell.left >= name.right - 1 && cell.right <= box.right + 1;
    });
    is(await seen(), true);
    await p.key("ArrowLeft", { times: 3 });
    is(await here(p), "36");
    is(await seen(), true);
  }),
  test("data table: sorts up, down and back, nothing goes last, and Shift sorts by a second one", async (open) => {
    const p = await open("few");
    await p.click("css:[role=columnheader][data-col='1'] button");
    is(await header(p, "Size"), "ascending");
    is((await names(p)).at(-1), "Pair 9");
    await p.click("css:[role=columnheader][data-col='1'] button");
    is(await header(p, "Size"), "descending");
    is((await names(p)).at(-1), "Pair 9");
    await p.click("css:[role=columnheader][data-col='1'] button");
    is(await header(p, "Size"), null);
    is((await names(p)).slice(0, 2), ["Pair 0", "Pair 7"]);
    // By keyboard: the kind, and in each kind by name, where 10 comes after 9.
    await p.run(() => document.querySelector("[role=grid]").focus());
    await p.key("Control+Home");
    await p.key("ArrowUp");
    await p.key("ArrowRight", { times: 3 });
    await p.key("Enter");
    await p.key("ArrowLeft", { times: 2 });
    await p.key("Shift+Enter");
    is(await names(p), ["Pair 0", "Pair 3", "Pair 6", "Pair 9", "Pair 2", "Pair 5", "Pair 8", "Pair 11", "Pair 1", "Pair 4", "Pair 7", "Pair 10"]);
  }),
  test("data table: chooses one, a range and all, and keeps what a filter hides", async (open) => {
    const p = await open("few");
    await p.click("Select Pair 7");
    await p.run(() => document.querySelector("[role=grid]").focus());
    await p.key("Shift+ArrowDown", { times: 2 });
    is((await log(p)).at(-1), "chosen p1+p2+p3 3");
    await p.key("Meta+a");
    is((await log(p)).at(-1), "chosen p1+p2+p3+p0+p4 12");
    await p.click("Look");
    await p.type("elan");
    await p.until(() => document.querySelector("[role=status]:not([popover])").textContent === "4 of 12 rows");
    await p.click("All rows");
    is((await log(p)).at(-1).split(" ").at(-1), "8");
    is(await p.run(() => document.querySelectorAll("[role=row][aria-selected=true]").length), 0);
  }),
  test("data table: filters from the header, by keyboard", async (open) => {
    const p = await open("few");
    await p.run(() => document.querySelector("[role=grid]").focus());
    await p.key("ArrowUp");
    await p.key("ArrowRight", { times: 3 });
    await p.key("Alt+ArrowDown");
    await isShown(p, "css:[role=dialog]");
    await focused(p, "Derby");
    await p.key(" ");
    await p.until(() => document.querySelectorAll("[role=rowgroup] [role=row]").length === 4);
    await p.key("Escape");
    await isGone(p, "css:[role=dialog]");
    await focused(p, "Pairs");
    await isShown(p, "Filter Kind, on");
  }),
  test("data table: a column is made wider by hand and by keys, and Escape takes it back", async (open) => {
    const p = await open("few");
    const width = () => p.run(() => Math.round(document.querySelector("[role=columnheader][data-col='1']").getBoundingClientRect().width));
    const line = await p.run(() => { const r = document.querySelector("[role=columnheader][data-col='1']").getBoundingClientRect(); return { x: r.right - 3, y: r.top + 15 }; });
    is(await width(), 120);
    await p.move(line.x, line.y);
    await p.down();
    await p.move(line.x + 40, line.y, 4);
    is(await width(), 160);
    await p.key("Escape");
    is(await width(), 120);
    await p.up();
    await p.move(line.x, line.y);
    await p.down();
    await p.move(line.x + 30, line.y, 4);
    await p.up();
    is(await width(), 150);
    await p.run(() => document.querySelector("[role=grid]").focus());
    await p.key("ArrowUp");
    await p.key("ArrowRight", { times: 2 });
    await p.key("Alt+ArrowRight");
    is(await width(), 166);
  }),
  test("data table: 100,000 rows, few of them drawn, and the last one a key away", async (open) => {
    const p = await open("many");
    assert(await count(p, "[role=row]") < 40);
    await p.run(() => document.querySelector("[role=grid]").focus());
    await p.key("ArrowRight");
    await p.key("Control+End");
    await p.key("Home");
    await p.key("ArrowRight");
    is(await here(p), "Pair 99993");
    is(await p.run(() => document.querySelector("[role=grid]").ariaRowCount), "100001");
    const took = await p.run(async () => {
      const button = document.querySelector("[role=columnheader][data-col='0'] button");
      const began = performance.now();
      button.click();
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      return performance.now() - began;
    });
    console.log(`      sorting 100,000 names took ${Math.round(took)} ms`);
    await p.key("Control+Home");
    await p.key("ArrowRight");
    is((await names(p)).slice(0, 3), ["Pair 0", "Pair 1", "Pair 2"]);
    assert(await count(p, "[role=row]") < 60);
  }),
];

export const long = [
  test("virtual list: 100,000 rows of two heights, and what is in sight is there", async (open) => {
    const p = await open("long");
    assert(await count(p, "[role=listitem]") < 40);
    const list = await p.ax("css:[role=list]");
    is(list.name, "Long");
    await p.run(() => { document.querySelector("[role=list]").scrollTop = 1e9; });
    await isShown(p, "Row 99999");
    const [bottom, edge] = await p.run(() => [window.findOne("Row 99999").getBoundingClientRect().bottom, document.querySelector("[role=list]").getBoundingClientRect().bottom]);
    assert(Math.abs(bottom - edge) < 2, `${bottom} ${edge}`);
  }),
  test("table: a real one, with its name, headers and a sum", async (open) => {
    const p = await open("facts");
    is(await p.run(() => { const t = document.querySelector("table"); return [t.caption.textContent, t.tHead.rows[0].cells.length, t.tBodies[0].rows[0].cells[0].scope, t.tFoot.rows[0].cells[1].textContent]; }), ["Facts", 3, "row", "77"]);
  }),
];
