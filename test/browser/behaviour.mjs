import assert from "node:assert/strict";

const test = (name, run) => ({ name, run });
const is = assert.deepEqual;
const log = (p) => p.run(() => window.log.splice(0));
const shown = (what) => Boolean(window.findOne(what));
const isShown = (p, what) => p.until(shown, what);
const isGone = (p, what) => p.until((what) => !window.findOne(what), what);
/** Waits until a sheet no longer moves. */
const settled = (p) => p.until(() => new Promise((done) => {
  const top = () => { const b = document.querySelector("dialog")?.getBoundingClientRect(); return b && `${b.left} ${b.top}`; };
  const before = top();
  setTimeout(() => done(before !== undefined && top() === before), 120);
}));
const focused = (p, name) => p.until((name) => window.nameOf(document.activeElement) === name, name);

export const menu = [
  test("menu: keys open it, move, find by typing, choose, and give the focus back", async (open) => {
    const p = await open("menu");
    await p.key("Tab");
    await p.key("ArrowDown");
    await focused(p, "Rename");
    await p.key("ArrowDown", { times: 2 });
    is(await p.focus(), "Locked");
    await p.key("Enter");
    is(await log(p), []);
    await p.key("End");
    is(await p.focus(), "Grid");
    await p.key("ArrowDown");
    is(await p.focus(), "Rename");
    await p.type("du");
    is(await p.focus(), "Duplicate");
    await p.key("Enter");
    await isGone(p, "css:[role=menu]");
    is(await log(p), ["duplicate"]);
    is(await p.focus(), "Actions");
    await p.key("ArrowUp");
    await focused(p, "Grid");
  }),
  test("menu: Escape closes one level at a time, the arrow keys go in and out", async (open) => {
    const p = await open("menu");
    await p.key("Tab");
    await p.key("Enter");
    await focused(p, "Rename");
    await p.type("sh");
    await p.key("ArrowRight");
    await focused(p, "Copy link");
    await p.key("ArrowDown");
    await p.key("ArrowRight");
    await focused(p, "Mira");
    await p.key("ArrowLeft");
    await focused(p, "People");
    await p.key("Escape");
    await focused(p, "Share");
    await isGone(p, "Copy link");
    await p.key("Escape");
    await focused(p, "Actions");
    await isGone(p, "css:[role=menu]");
  }),
  test("menu: right to left turns the arrows and the side round", async (open) => {
    const p = await open("menu", { rtl: true });
    await p.key("Tab");
    await p.key("Enter");
    await focused(p, "Rename");
    await p.type("sh");
    await p.key("ArrowLeft");
    await focused(p, "Copy link");
    const [item, sub] = [await p.find("Share"), await p.find("Copy link")];
    assert(sub.right <= item.left + 8, `${sub.right} ${item.left}`);
    await p.key("ArrowRight");
    await focused(p, "Share");
  }),
  test("menu: press, slide, let go chooses. A press outside only closes", async (open) => {
    const p = await open("menu");
    await p.hover("Actions");
    await p.down();
    await isShown(p, "Rename");
    const to = await p.find("Duplicate");
    await p.move(to.x, to.y, 5);
    await p.up();
    await isGone(p, "css:[role=menu]");
    is(await log(p), ["duplicate"]);
    await p.click("Actions");
    await isShown(p, "Rename");
    await p.sleep(400);
    // It is still there after a plain click, and the click outside does nothing else.
    await isShown(p, "Rename");
    const beside = await p.run(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent === "Beside").getBoundingClientRect(); return { x: b.right - 4, y: b.top + 4 }; });
    await p.move(beside.x, beside.y);
    await p.down();
    await p.up();
    await isGone(p, "css:[role=menu]");
    is(await log(p), []);
    await p.down();
    await p.up();
    is(await log(p), ["beside"]);
  }),
  test("menu: the pointer opens a submenu, and may cut the corner to it", async (open) => {
    const p = await open("menu");
    await p.click("Actions");
    await p.hover("Share");
    const copy = await p.find("Copy link");
    const people = await p.find("People");
    await p.move(people.left + 6, people.y, 6);
    await p.sleep(350);
    await isShown(p, "Copy link");
    await p.move(copy.x, copy.y);
    await p.down();
    await p.up();
    is(await log(p), ["copy"]);
    await isGone(p, "css:[role=menu]");
  }),
  test("menu: a checked item can stay open", async (open) => {
    const p = await open("menu");
    await p.click("Actions");
    is((await p.ax("Grid")).checked, "false");
    await p.click("Grid");
    await p.until(() => window.findOne("Grid")?.getAttribute("aria-checked") === "true");
    is((await p.ax("Grid")).role, "menuitemcheckbox");
    await isShown(p, "Rename");
  }),
  test("menu: right click, long press and the menu key open it in place", async (open) => {
    const p = await open("menu");
    const at = await p.find("Canvas", { dx: 0.3, dy: 0.4 });
    await p.move(at.x, at.y);
    await p.down("right");
    await p.up("right");
    const first = await p.find("Rename");
    assert(Math.abs(first.left - at.x) < 12 && first.top > at.y && first.top < at.y + 20, JSON.stringify([first, at]));
    await p.key("Escape");
    await isGone(p, "css:[role=menu]");
    await p.run(() => window.findOne("Canvas").focus());
    await p.key("Shift+F10");
    await focused(p, "Rename");
    await p.key("Escape");
    await focused(p, "Canvas");
    const touch = await open("menu", { touch: true });
    const spot = await touch.find("Canvas");
    await touch.touch("touchStart", [{ x: spot.x, y: spot.y }]);
    await isShown(touch, "Rename");
    await touch.touch("touchEnd");
    await touch.sleep(100);
    await touch.tap("Duplicate");
    await isGone(touch, "css:[role=menu]");
    is(await log(touch), ["duplicate"]);
  }),
  test("menu: names and roles for a screen reader", async (open) => {
    const p = await open("menu");
    const button = await p.ax("Actions");
    is([button.role, button.name, button.hasPopup, button.expanded], ["button", "Actions", "menu", false]);
    await p.click("Actions");
    const panel = await p.ax("css:[role=menu]");
    is([panel.role, panel.name], ["menu", "Actions"]);
    const [locked, share] = [await p.ax("Locked"), await p.ax("Share")];
    is([locked.role, locked.disabled, share.hasPopup], ["menuitem", true, "menu"]);
  }),
];

export const select = [
  test("select: keys, typing to find, Tab keeps the choice", async (open) => {
    const p = await open("select");
    await p.key("Tab");
    await p.key("ArrowDown");
    await isShown(p, "css:[role=listbox]");
    is(await p.run(() => document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.textContent), "Banana");
    await p.key("ArrowDown", { times: 2 });
    await p.key("Enter");
    await isGone(p, "css:[role=listbox]");
    is(await log(p), ["fruit cherry"]);
    is(await p.run(() => new FormData(document.querySelector("form")).get("fruit")), "cherry");
    await p.type("ap");
    await isShown(p, "css:[role=listbox]");
    is(await p.run(() => document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.textContent), "Apple");
    await p.key("Escape");
    await isGone(p, "css:[role=listbox]");
    is(await log(p), []);
    await p.key("Enter");
    await isShown(p, "css:[role=listbox]");
    await p.key("Home");
    await p.key("Tab");
    is(await log(p), ["fruit apple"]);
    await focused(p, "After");
  }),
  test("select: mouse, both as two clicks and as one press", async (open) => {
    const p = await open("select");
    const button = await p.find("css:[role=combobox]");
    await p.click("css:[role=combobox]");
    is(await p.run(() => document.activeElement.matches(":focus-visible")), false);
    await p.click("Grape");
    await isGone(p, "css:[role=listbox]");
    is(await log(p), ["fruit grape"]);
    await p.move(button.x, button.y);
    await p.down();
    const to = await p.find("Cherry");
    await p.move(to.x, to.y, 4);
    await p.up();
    is(await log(p), ["fruit cherry"]);
    await p.click("css:[role=combobox]");
    await p.click("Fig");
    is(await log(p), []);
  }),
  test("select: name, hint and value for a screen reader", async (open) => {
    const p = await open("select");
    const node = await p.ax("css:[role=combobox]");
    is([node.role, node.name, node.description, node.hasPopup, node.expanded], ["combobox", "Fruit", "Pick one.", "listbox", false]);
    is(await p.run(() => document.querySelector("[role=combobox]").textContent), "Banana");
  }),
];

export const number = [
  test("number: arrows step, limits hold, one commit for a held key", async (open) => {
    const p = await open("number");
    await p.key("Tab");
    await p.key("ArrowUp");
    is(await log(p), ["width 101", "commit 101"]);
    await p.key("Shift+ArrowDown", { times: 2 });
    is((await log(p)).filter((l) => l.startsWith("width")), ["width 91", "width 81"]);
    await p.key("Shift+ArrowUp", { times: 20 });
    const said = await log(p);
    is(said.filter((l) => l.startsWith("width")).at(-1), "width 200");
    const node = await p.ax("css:input");
    is([node.role, node.name, node.valuetext, node.valuemax], ["spinbutton", "Width", "200 pt", 200]);
  }),
  test("number: typing takes sums, Escape takes back, nonsense changes nothing", async (open) => {
    const p = await open("number");
    await p.key("Tab");
    await p.type("12*2 + 4");
    await p.key("Enter");
    is(await log(p), ["width 28", "commit 28"]);
    await p.type("99");
    await p.key("Escape");
    is(await p.run(() => document.querySelector("input").value), "28");
    await p.key("Meta+a");
    await p.type("abc");
    await p.key("Tab");
    is(await p.run(() => document.querySelector("input").value), "28");
    is(await log(p), []);
    await p.key("Meta+a");
    await p.type("0,75");
    await p.key("Tab");
    is(await p.run(() => document.querySelectorAll("input")[1].value), "0.75");
  }),
  test("number: drag the mark, Shift is faster, Escape puts it back", async (open) => {
    const p = await open("number");
    const mark = await p.hover("W");
    await p.down();
    await p.move(mark.x + 40, mark.y, 10);
    await p.up();
    const said = await log(p);
    is([said.at(-2), said.at(-1)], ["width 120", "commit 120"]);
    await p.move(mark.x, mark.y);
    await p.down();
    await p.move(mark.x - 20, mark.y, 5);
    await p.key("Escape");
    await p.up();
    is((await log(p)).at(-1), "width 120");
    // A click on the mark goes into the field.
    await p.move(mark.x, mark.y);
    await p.down();
    await p.up();
    is(await p.focus(), "Width");
  }),
];

export const dialog = [
  test("dialog: keeps the focus inside, Escape goes from the newest to the oldest, focus returns", async (open) => {
    const p = await open("dialog");
    await p.click("Open");
    await focused(p, "Name");
    const node = await p.ax("css:dialog");
    is([node.role, node.name, node.description, node.modal], ["dialog", "Rename", "New name.", true]);
    for (let i = 0; i < 8; i++) {
      await p.key("Tab");
      assert(await p.run(() => document.activeElement === document.body || document.querySelector("dialog").contains(document.activeElement)), "the focus left the dialog");
    }
    await p.click("Second");
    await isShown(p, "Inside");
    await p.key("Escape");
    await isGone(p, "Inside");
    await focused(p, "Second");
    is(await log(p), ["close two"]);
    await p.click("css:dialog [role=combobox]");
    await isShown(p, "css:[role=listbox]");
    await p.key("Escape");
    await isGone(p, "css:[role=listbox]");
    is(await log(p), []);
    await p.run(() => document.querySelector("dialog input[role=spinbutton]").focus());
    await p.type("9");
    await p.key("Escape");
    is(await log(p), []);
    await p.key("Escape");
    is(await log(p), ["close one"]);
    await isGone(p, "css:dialog");
    is(await p.focus(), "Open");
  }),
  test("dialog: one that is drawn only while it is open gives the focus back, too", async (open) => {
    const p = await open("dialog");
    await p.click("Gone");
    await focused(p, "In it");
    await p.key("Escape");
    await isGone(p, "css:dialog");
    is(await p.focus(), "Gone");
    is(await p.run(() => document.documentElement.style.overflow), "");
  }),
  test("dialog: under a finger it does not bring up the keyboard", async (open) => {
    const p = await open("dialog", { width: 390, height: 800, touch: true });
    await p.tap("Open");
    await isShown(p, "Rename");
    is(await p.run(() => document.activeElement === document.querySelector("dialog")), true);
  }),
  test("dialog: a press beside it closes it, a drag out of it does not", async (open) => {
    const p = await open("dialog");
    await p.click("Open");
    const field = await p.hover("Name");
    await p.sleep(250);
    await p.down();
    await p.move(20, 400, 5);
    await p.up();
    await isShown(p, "css:dialog");
    is(await log(p), []);
    assert(field.x > 100);
    await p.down();
    await p.up();
    await isGone(p, "css:dialog");
    is(await log(p), ["close one"]);
  }),
  test("dialog: one that asks stays until it has an answer", async (open) => {
    const p = await open("dialog");
    await p.click("Ask");
    await isShown(p, "Keep");
    await p.key("Escape", { times: 3 });
    await p.sleep(250);
    await p.move(10, 500);
    await p.down();
    await p.up();
    await isShown(p, "Keep");
    is(await log(p), []);
    await p.click("Keep");
    await isGone(p, "css:dialog");
  }),
  test("dialog: the page behind does not scroll and does not jump", async (open) => {
    const p = await open("dialog");
    await p.move(500, 500);
    await p.wheel(300);
    await p.until(() => scrollY > 100);
    const before = await p.run(() => [scrollY, document.querySelector("button").getBoundingClientRect().left]);
    await p.run(() => window.findOne("Open").click());
    await isShown(p, "css:dialog");
    is(await p.run(() => [scrollY, document.querySelector("button").getBoundingClientRect().left]), before);
    await p.move(20, 400);
    await p.wheel(300);
    await p.sleep(150);
    is(await p.run(() => scrollY), before[0]);
    await p.key("Escape");
    await isGone(p, "css:dialog");
    is(await p.run(() => scrollY), before[0]);
    await p.wheel(100);
    await p.until((y) => scrollY > y, before[0]);
  }),
];

export const sheet = [
  test("sheet: a finger pulls it down, a short pull puts it back", async (open) => {
    const p = await open("dialog", { width: 390, height: 800, touch: true });
    await p.tap("Sheet");
    await isShown(p, "Below");
    await settled(p);
    const head = await p.find("css:dialog h2");
    const top = () => p.run(() => document.querySelector("dialog").getBoundingClientRect().top);
    const rest = await top();
    await p.swipe({ x: head.x, y: head.y }, { x: head.x, y: head.y + 24 }, { ms: 200, hold: 120 });
    await p.until((rest) => Math.abs(document.querySelector("dialog").getBoundingClientRect().top - rest) < 1, rest);
    is(await log(p), []);
    await p.swipe({ x: head.x, y: head.y }, { x: head.x, y: head.y + 110 }, { ms: 90 });
    await isGone(p, "css:dialog");
    is(await log(p), ["close sheet"]);
    is(await p.focus(), "Sheet");
  }),
  test("sheet: caught on its way out, it comes along with the finger", async (open) => {
    const p = await open("dialog", { width: 390, height: 800, touch: true });
    await p.tap("Stops");
    const at = () => p.run(() => new DOMMatrix(getComputedStyle(document.querySelector("dialog")).transform).m42);
    // While it is still coming up.
    await p.until(() => { const d = document.querySelector("dialog"); return d && new DOMMatrix(getComputedStyle(d).transform).m42 < d.offsetHeight * 0.85; });
    const head = { x: 195, y: 785 };
    await p.touch("touchStart", [head]);
    await p.sleep(60);
    const held = await at();
    await p.sleep(80);
    assert(Math.abs((await at()) - held) < 0.5, "it kept moving under the finger");
    await p.touch("touchMove", [{ x: head.x, y: head.y - 30 }]);
    await p.touch("touchMove", [{ x: head.x, y: head.y - 60 }]);
    // On a busy machine the second move takes longer than one frame to arrive.
    await p.until((to) => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector("dialog")).transform).m42 - to) < 12, held - 60);
    await p.touch("touchEnd");
  }),
  test("sheet: at rest it follows a finger whose first move is a long one", async (open) => {
    const p = await open("dialog", { width: 390, height: 800, touch: true });
    await p.tap("Stops");
    await p.until(() => Boolean(document.querySelector("dialog")) && document.getAnimations().every((a) => a.playState !== "running"));
    const at = () => p.run(() => new DOMMatrix(getComputedStyle(document.querySelector("dialog")).transform).m42);
    const rest = await at();
    await p.touch("touchStart", [{ x: 195, y: 785 }]);
    await p.touch("touchMove", [{ x: 195, y: 735 }]);
    await p.touch("touchMove", [{ x: 195, y: 725 }]);
    await p.until((to) => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector("dialog")).transform).m42 - to) < 4, rest - 60);
    await p.touch("touchEnd");
  }),
  test("sheet: two heights, and its content scrolls once it is up", async (open) => {
    const p = await open("dialog", { width: 390, height: 800, touch: true });
    await p.tap("Stops");
    await p.until(() => Boolean(document.querySelector("dialog")));
    await settled(p);
    const top = () => p.run(() => Math.round(document.querySelector("dialog").getBoundingClientRect().top));
    const half = await top();
    const height = await p.run(() => document.querySelector("dialog").offsetHeight);
    assert(Math.abs(half - (800 - height * 0.4)) < 3, `${half}`);
    const head = await p.find("css:dialog h2");
    await p.swipe({ x: head.x, y: head.y }, { x: head.x, y: head.y - 260 }, { ms: 160 });
    await settled(p);
    const full = await top();
    assert(Math.abs(full - (800 - height)) < 3, `${full}`);
    await p.swipe({ x: 195, y: 600 }, { x: 195, y: 300 }, { ms: 120 });
    await p.sleep(200);
    assert((await p.run(() => window.findOne("css:dialog p").parentElement.scrollTop)) > 50);
    is(await top(), full);
  }),
  test("sheet: from the side, also right to left, and Escape", async (open) => {
    for (const rtl of [false, true]) {
      const p = await open("dialog", { rtl });
      await p.run(() => window.findOne("Side").click());
      await settled(p);
      const box = await p.run(() => { const { left, right } = document.querySelector("dialog").getBoundingClientRect(); return [Math.round(left), Math.round(innerWidth - right)]; });
      is(rtl ? box[0] : box[1], 0);
      await p.key("Escape");
      await isGone(p, "css:dialog");
    }
  }),
];

export const popover = [
  test("popover: focus goes in and comes back, Escape closes the list before the popover", async (open) => {
    const p = await open("popover");
    await p.key("Tab");
    await p.key("Enter");
    await focused(p, "Fruit");
    await p.key("ArrowDown");
    await isShown(p, "css:[role=listbox]");
    await p.key("Escape");
    await isGone(p, "css:[role=listbox]");
    await isShown(p, "Done");
    await p.key("Escape");
    await isGone(p, "Done");
    is(await p.focus(), "Change");
  }),
  test("popover: a press outside closes it and still does its work", async (open) => {
    const p = await open("popover");
    await p.click("Change");
    await isShown(p, "Done");
    const b = await p.run(() => { const r = window.findOne("Rerun").getBoundingClientRect(); return { x: r.right - 3, y: r.top + 3 }; });
    await p.move(b.x, b.y);
    await p.down();
    await p.up();
    await isGone(p, "Done");
    is(await p.focus(), "Rerun");
  }),
  test("tooltip: waits, shows for keys at once, goes with Escape, is read as a description", async (open) => {
    const p = await open("popover");
    await p.hover("Rerun");
    is(await p.run(() => document.querySelectorAll("[role=tooltip]").length), 0);
    await isShown(p, "css:[role=tooltip]:popover-open");
    is((await p.ax("Rerun")).description, "Runs it again");
    await p.key("Escape");
    await isGone(p, "css:[role=tooltip]:popover-open");
    await p.move(600, 600);
    await p.key("Tab", { times: 3 });
    is(await p.focus(), "Search");
    await isShown(p, "css:[role=tooltip]:popover-open");
    const icon = await p.ax("Search");
    is([icon.name, icon.description ?? ""], ["Search", ""]);
    await p.click("Search");
    await isGone(p, "css:[role=tooltip]:popover-open");
  }),
];

export const choice = [
  test("segmented: one stop for Tab, arrows choose and skip what is off", async (open) => {
    const p = await open("choice");
    await p.key("Tab");
    is(await p.focus(), "Phone");
    await p.key("ArrowRight");
    is(await p.focus(), "Pad");
    await p.key("ArrowLeft");
    await p.key("ArrowLeft");
    is(await log(p), ["device pad", "device phone", "device both"]);
    const node = await p.ax("Both");
    is([node.role, node.checked], ["radio", "true"]);
    await p.key("Tab");
    is(await p.focus(), "Logs");
  }),
  test("segmented: press and slide, right to left too", async (open) => {
    for (const rtl of [false, true]) {
      const p = await open("choice", { rtl });
      await p.hover("Phone");
      await p.down();
      const to = await p.find("Both");
      await p.move(to.x, to.y, 6);
      is(await log(p), []);
      await p.up();
      is(await log(p), ["device both"]);
      await p.until(() => {
        const [group, item] = [document.querySelector("[role=radiogroup]"), window.findOne("Both")];
        return Math.abs(group.firstElementChild.getBoundingClientRect().left - item.getBoundingClientRect().left) < 1;
      });
      await p.run((dir) => { document.documentElement.dir = dir; }, rtl ? "ltr" : "rtl");
      await p.until(() => Math.abs(document.querySelector("[role=radiogroup]").firstElementChild.getBoundingClientRect().left - window.findOne("Both").getBoundingClientRect().left) < 1);
    }
  }),
  test("tabs: arrows change the panel, roles and names fit", async (open) => {
    const p = await open("choice");
    await p.click("Logs");
    await p.key("ArrowRight");
    await p.until(() => document.querySelector("[role=tabpanel]").textContent === "Requests");
    await p.key("End");
    is(await p.focus(), "Layers");
    const [tab, panel] = [await p.ax("Layers"), await p.ax("css:[role=tabpanel]")];
    is([tab.role, tab.selected, panel.role, panel.name], ["tab", true, "tabpanel", "Layers"]);
  }),
  test("switch, checkbox, slider and a busy button", async (open) => {
    const p = await open("choice");
    is((await p.ax("css:input[role=switch]")).role, "switch");
    is((await p.ax("css:input[type=checkbox]:not([role])")).checked, "mixed");
    await p.click("Motion");
    await p.run(() => document.querySelector("input[role=switch]").focus());
    await p.key(" ");
    await p.click("Some");
    await p.click("Locked");
    await p.click("Busy");
    is(await log(p), ["switch true", "switch false", "check true"]);
    await p.run(() => document.querySelector("input[type=range]").focus());
    await p.key("ArrowRight");
    is(await log(p), ["commit 41"]);
    const node = await p.ax("css:input[type=range]");
    is([node.role, node.name, node.valuetext], ["slider", "Volume", "41 %"]);
    const thumb = await p.find("css:input[type=range]", { dx: 0.41 });
    await p.move(thumb.x, thumb.y);
    await p.down();
    await p.move(thumb.right - 2, thumb.y, 5);
    await p.up();
    is(await log(p), ["commit 100"]);
  }),
  test("field: label, hint and error belong together", async (open) => {
    const p = await open("field");
    const before = await p.ax("css:input");
    is([before.role, before.name, before.description, before.invalid], ["textbox", "Email", "Add the part after the @.", "true"]);
    await p.click("Email");
    await p.key("End");
    await p.type("b.com");
    const after = await p.ax("css:input");
    is([after.description, after.invalid], ["For the receipt.", "false"]);
  }),
];

export const list = [
  test("list: 10,000 rows, few drawn, keys and typing reach all of them", async (open) => {
    const p = await open("list");
    const drawn = () => p.run(() => document.querySelectorAll("[role=option]").length);
    assert((await drawn()) < 40);
    await p.key("Tab");
    is(await log(p), []);
    await p.key("ArrowDown");
    is(await log(p), ["row r1"]);
    // The row after it is off, and skipped.
    await p.key("ArrowDown");
    is(await log(p), ["row r3"]);
    await p.type("zeb");
    is(await log(p), ["row r7000"]);
    assert((await drawn()) < 40);
    const active = await p.run(() => { const e = document.getElementById(document.activeElement.getAttribute("aria-activedescendant")); const b = e.getBoundingClientRect(); const l = document.activeElement.getBoundingClientRect(); return [e.textContent, e.getAttribute("aria-posinset"), b.top >= l.top && b.bottom <= l.bottom]; });
    is(active, ["Zebra", "7001", true]);
    await p.sleep(700);
    await p.key("End");
    is(await log(p), ["row r9999"]);
    await p.key("PageUp");
    const [page] = await log(p);
    assert(/row r99(8|9)\d/.test(page) && page !== "row r9999", page);
  }),
  test("list: a scroll far away keeps the active row for the screen reader", async (open) => {
    const p = await open("list");
    await p.click("Row 5");
    await p.run(() => { document.querySelector("[role=listbox]").scrollTop = 3570 * document.querySelector("[role=option]").offsetHeight; });
    await p.until(() => document.querySelector("[role=listbox]").textContent.includes("Row 3580"));
    is(await p.run(() => document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.textContent), "Row 5");
    await p.key("ArrowDown");
    is((await log(p)).at(-1), "row r5");
    await p.until(() => document.querySelector("[role=listbox]").scrollTop < 300);
  }),
  test("tree: opens, goes in, goes out, and finds", async (open) => {
    const p = await open("list");
    await p.key("Tab", { times: 2 });
    await p.key("ArrowDown");
    await p.key("Home");
    await p.key("ArrowRight");
    await isShown(p, "App.swift");
    await p.key("ArrowRight");
    is(await p.run(() => window.findOne("Views").getAttribute("aria-level")), "2");
    await p.type("vie");
    await p.sleep(700);
    await p.key("ArrowRight");
    await isShown(p, "Home.swift");
    await p.key("ArrowRight");
    is((await log(p)).at(-1), "file home");
    await p.key("ArrowLeft");
    await p.key("ArrowLeft");
    await isGone(p, "Home.swift");
    const node = await p.ax("Views");
    is([node.role, node.expanded, node.level], ["treeitem", false, 2]);
    await p.click("README");
    is((await log(p)).at(-1), "file readme");
  }),
  test("list: rows of different heights are in the right place", async (open) => {
    const p = await open("list");
    await p.run(() => { window.findOne("Log").scrollTop = 30 * 5000; });
    await isShown(p, "Line 5000");
    const [a, b] = await p.run(() => ["Line 5000", "Line 5001"].map((t) => window.findOne(t).getBoundingClientRect().top));
    is(b - a, 40);
  }),
];

export const palette = [
  test("palette: the best answer is ready, Enter runs it, the focus stays in the field", async (open) => {
    const p = await open("palette");
    await p.click("Commands");
    await focused(p, "Commands");
    const active = () => p.run(() => document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.querySelector("span:not([aria-hidden])")?.textContent);
    is(await active(), "Take screenshot");
    await p.type("ss");
    is(await active(), "Start session");
    await p.key("Enter");
    is(await log(p), ["start"]);
    await isGone(p, "css:dialog");
    is(await p.focus(), "Commands");
    await p.key("Enter");
    await isShown(p, "css:dialog");
    is(await p.run(() => document.querySelector("dialog input").value), "");
    await p.type("zzzz");
    await isShown(p, "Nothing found.");
    await p.key("Enter");
    is(await log(p), []);
    await p.key("Escape");
    await isGone(p, "css:dialog");
  }),
  test("palette: other words find a command, and a dialog it opens has the focus", async (open) => {
    const p = await open("palette");
    await p.click("Commands");
    await p.type("remove");
    await p.key("Enter");
    await focused(p, "Yes");
    await p.key("Escape");
    await focused(p, "Commands");
  }),
  test("palette: arrows go round, and long results stay in view", async (open) => {
    const p = await open("palette");
    await p.click("Commands");
    await p.key("ArrowUp");
    await isShown(p, "Number 499");
    await p.key("ArrowDown", { times: 3 });
    is(await p.run(() => document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.textContent), "Delete project");
  }),
];

export const toast = [
  test("toast: goes by itself, waits while it is under the pointer", async (open) => {
    const p = await open("toast");
    await p.click("Save");
    await isShown(p, "Saved");
    is(await p.run(() => document.querySelector("[role=status]").textContent.includes("Saved")), true);
    await isGone(p, "Saved");
    await p.click("Save");
    await p.hover("Saved");
    await p.sleep(1200);
    await isShown(p, "Saved");
    await p.move(500, 100);
    await isGone(p, "Saved");
  }),
  test("toast: F6 goes to it, its action runs, a swipe throws it away", async (open) => {
    const p = await open("toast");
    await p.click("Close it");
    await p.click("Close it");
    is(await p.run(() => document.querySelectorAll("[role=status] > div").length), 1);
    await p.key("F6");
    is(await p.focus(), "Undo");
    await p.key("Enter");
    is(await log(p), ["undo"]);
    await isGone(p, "Closed");
    await p.click("Close it");
    await p.sleep(300);
    const at = await p.hover("Closed", { dx: 0.8 });
    await p.down();
    await p.move(at.x + 160, at.y, 8);
    await p.up();
    await isGone(p, "Closed");
  }),
  test("toast: three at once, and above a dialog", async (open) => {
    const p = await open("toast");
    await p.click("Many");
    await isShown(p, "Many 4");
    is(await p.run(() => document.querySelectorAll("[role=status] > div").length), 3);
    await p.click("Clear");
    await isGone(p, "Many 4");
    await p.click("Dialog");
    await p.click("Tell");
    // Within reach of the pointer and of a screen reader, although a modal dialog is open.
    await isShown(p, "From dialog");
    const region = await p.ax("css:[role=status]");
    is([region.ignored, region.role, region.name], [false, "status", "Notifications"]);
    await p.click("Dismiss");
    await isGone(p, "From dialog");
    await isShown(p, "css:dialog");
    await p.click("Tell");
    await isShown(p, "From dialog");
    await p.key("Escape");
    await isGone(p, "css:dialog");
    await isShown(p, "From dialog");
    await p.click("Dismiss");
    await isGone(p, "From dialog");
  }),
];

export const splitter = [
  test("splitter: drag, keys, limits, double click, and Escape", async (open) => {
    for (const rtl of [false, true]) {
      const p = await open("splitter", { rtl });
      const line = await p.hover("css:[role=separator]");
      const way = rtl ? -1 : 1;
      await p.down();
      await p.move(line.x + 50 * way, line.y, 5);
      is(await log(p), []);
      is(await p.run(() => document.querySelector("[role=separator]").getAttribute("aria-valuenow")), "250");
      await p.up();
      is(await log(p), ["size 250"]);
      await p.key(rtl ? "ArrowLeft" : "ArrowRight");
      const [stepped] = await log(p);
      assert(Number(stepped.split(" ")[1]) > 250, stepped);
      await p.key("Home");
      is(await log(p), ["size 100"]);
      await p.key("End");
      is(await log(p), ["size 400"]);
      const now = await p.hover("css:[role=separator]");
      await p.down();
      await p.move(now.x - 80 * way, now.y, 4);
      await p.key("Escape");
      await p.up();
      is(await p.run(() => document.querySelector("[role=separator]").getAttribute("aria-valuenow")), "400");
      await p.doubleClick("css:[role=separator]");
      is((await log(p)).at(-1), "size 200");
      const node = await p.ax("css:[role=separator]");
      is([node.role, node.name, node.valuemin, node.valuemax], ["separator", "Files", 100, 400]);
    }
  }),
];
