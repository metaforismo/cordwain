import assert from "node:assert/strict";
import { activeRow, focused, is, isGone, isShown, log, test } from "./tools.mjs";

const at = (p) => p.run(() => window.nameOf(document.activeElement));

export const ask = [
  test("alert dialog: starts on the way out, says why it failed, and gives the focus back", async (open) => {
    const p = await open("ask");
    await p.click("More");
    await p.click("Delete");
    await focused(p, "Keep them");
    const box = await p.ax("css:dialog[open]");
    is([box.role, box.name, box.description], ["alertdialog", "Delete 3 orders?", "They cannot be brought back."]);
    // A press beside it is not an answer.
    await p.run(() => document.querySelector("dialog").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    await isShown(p, "css:dialog[open]");
    await p.click("Delete them");
    await p.until(() => document.querySelector("dialog [role=alert]")?.textContent === "The server is away.");
    // The failure is reported to the app as well, not only shown.
    is(p.errors.splice(0).length, 1);
    is(await log(p), []);
    await p.click("Delete them");
    await isGone(p, "css:dialog[open]");
    is(await log(p), ["deleted", "closed"]);
    await focused(p, "Delete");
  }),
  test("alert dialog: Escape is the way out", async (open) => {
    const p = await open("ask");
    await p.click("More");
    await p.click("Delete");
    await focused(p, "Keep them");
    await p.key("Escape");
    await isGone(p, "css:dialog[open]");
    is(await log(p), ["closed"]);
  }),
];

export const ways = [
  test("navigation menu: a button and links, Escape comes back, leaving closes it", async (open) => {
    const p = await open("ways");
    await p.key("Tab");
    await focused(p, "Today");
    is(await p.run(() => document.activeElement.getAttribute("aria-current")), "page");
    await p.key("Tab");
    is((await p.ax("Leathers")).expanded, false);
    await p.key("Enter");
    await isShown(p, "Calf");
    await p.key("Tab");
    await focused(p, "Calf");
    await p.key("Escape");
    await focused(p, "Leathers");
    await isGone(p, "Calf");
    await p.key("Enter");
    await isShown(p, "Suede");
    await p.key("Tab", { times: 3 });
    await focused(p, "Prices");
    await isGone(p, "Suede");
  }),
  test("links: the router of the app gets them all, but not a press with a key held", async (open) => {
    const p = await open("ways");
    await p.click("Prices");
    is(await log(p), ["went /prices"]);
    is(await p.run(() => [...document.querySelectorAll("a:not([data-routed])")].map((a) => a.textContent)), await p.run(() => [...document.querySelectorAll('a[target="_blank"]')].map((a) => a.textContent)));
    const guild = await p.run(() => { const a = document.querySelector('a[href="https://example.com"]'); return [a.target, a.rel]; });
    is(guild[0], "_blank");
    assert.match(guild[1], /noopener|noreferrer/);
  }),
  test("breadcrumbs: the hidden ones come out and the focus goes to the first of them", async (open) => {
    const p = await open("ways");
    await p.click("Show 3 more");
    await focused(p, "2026");
    is(await p.run(() => document.querySelectorAll('[aria-label="Breadcrumbs"] li').length), 6);
    is(await p.run(() => document.querySelector('[aria-label="Breadcrumbs"] [aria-current=page]').textContent), "Order");
  }),
  test("pagination: real links, always the same number of places", async (open) => {
    const p = await open("ways");
    const places = () => p.run(() => document.querySelectorAll("[aria-label=Pages] li").length);
    const before = await places();
    is(await p.run(() => window.findOne("Page 7").getAttribute("href")), "/page/7");
    await p.click("Page 7");
    is(await log(p), ["page 7"]);
    is(await p.run(() => window.findOne("Page 7").getAttribute("aria-current")), "page");
    await p.click("Page 24");
    is(await places(), before);
    is(await p.run(() => window.findOne("Next page").disabled), true);
  }),
  test("stepper: says what is done and what is wrong, and goes back", async (open) => {
    const p = await open("ways");
    is(await p.run(() => [...document.querySelectorAll('[aria-label="Your shoes"] li')].map((e) => [e.getAttribute("aria-current"), e.innerText.replace(/\s+/g, " ").trim()].join("|"))), ["|Done: Measure", "|To put right: Last", "step|3 Fitting", "|4 To come: Collect"]);
    await p.click("css:[aria-label='Your shoes'] li:first-child button");
    is(await log(p), ["step 0"]);
  }),
  test("hover card: waits, can be entered, and goes on Escape", async (open) => {
    const p = await open("ways");
    await p.hover("Ferenc");
    await isGone(p, "Write");
    await isShown(p, "Write");
    await p.hover("Write");
    await p.sleep(400);
    await isShown(p, "Write");
    await p.key("Escape");
    await isGone(p, "Write");
  }),
];

const bar = async (open, rtl) => {
  const [on, back] = rtl ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
  const p = await open("tools", { rtl });
  await p.key("Tab");
  await focused(p, "File");
  await p.key(on);
  await focused(p, "Edit");
  await p.key("ArrowDown");
  await focused(p, "Undo");
  await p.key("ArrowDown");
  await p.key(on);
  await focused(p, "Text");
  await p.key(back);
  await focused(p, "Copy as");
  await p.key(back);
  await focused(p, "New");
  await p.key("Escape");
  await focused(p, "File");
  await isGone(p, "css:[role=menu]");
  await p.key("ArrowUp");
  await focused(p, "Open");
  await p.key("Enter");
  is(await log(p), ["chose Open"]);
  await focused(p, "File");
};
export const tools = [
  test("menubar: arrows go along it and into it, past what is off", (open) => bar(open, false)),
  test("menubar: from right to left", (open) => bar(open, true)),
  test("menubar: once one is open the pointer opens the others", async (open) => {
    const p = await open("tools");
    await p.click("File");
    await isShown(p, "New");
    await p.hover("Edit");
    await isShown(p, "Undo");
    await isGone(p, "New");
    await p.click("Undo");
    is(await log(p), ["chose Undo"]);
  }),
  test("toolbar: one stop for Tab, a field keeps its arrows until the end of its text", async (open) => {
    const p = await open("tools");
    await p.key("Tab", { times: 2 });
    await focused(p, "Add");
    await p.key("ArrowRight");
    await focused(p, "Name");
    await p.key("Home");
    await p.key("ArrowRight");
    is(await at(p), "Name");
    await p.key("ArrowRight");
    is(await at(p), "Name");
    await p.key("ArrowRight");
    await focused(p, "Send");
    await p.key("ArrowRight");
    await focused(p, "Other ways");
    await p.key("ArrowRight");
    await focused(p, "Add");
    await p.key("Shift+Tab");
    await focused(p, "File");
    await p.key("Tab");
    await focused(p, "Add");
    await p.key("Tab");
    await focused(p, "Find");
  }),
  test("commands: grouped until someone looks for something, and the group is read out", async (open) => {
    const p = await open("tools");
    await p.click("Find");
    const rows = () => p.run(() => [...document.querySelectorAll("dialog [role=option]")].map((e) => e.textContent));
    is(await rows(), ["New orderGo to", "CustomersGo to", "PrintOrder"]);
    is(await p.run(() => [...document.querySelectorAll("dialog [role=listbox] [aria-hidden]")].map((e) => e.textContent)), ["Go to", "Order"]);
    await p.key("ArrowUp");
    is(await activeRow(p), "PrintOrder");
    await p.type("cus");
    is(await rows(), ["CustomersGo to"]);
    await p.key("Enter");
    is(await log(p), ["run c"]);
  }),
  test("toast: a failure says so in words and can be answered", async (open) => {
    const p = await open("tools");
    await p.click("Fail");
    await isShown(p, "Again");
    is(await p.run(() => document.querySelector("[role=status][popover] [data-open]").innerText.replace(/\s+/g, " ").trim()), "Error: No line Try again. Again");
    await p.key("F6");
    await focused(p, "Again");
    await p.key("Enter");
    is(await log(p), ["again"]);
    await isGone(p, "Again");
  }),
];
