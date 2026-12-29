import assert from "node:assert/strict";
import { activeRow, count, focused, is, isGone, isShown, log, test, valueOf } from "./tools.mjs";

export const text = [
  test("password: it can be looked at, and is hidden again when it is sent", async (open) => {
    const p = await open("texts");
    const type = () => p.run(() => window.findOne("Password").type);
    is(await type(), "password");
    await p.click("Show password");
    is(await type(), "text");
    await p.click("Password");
    await p.key("Enter");
    is(await type(), "password");
  }),
  test("search: Escape empties the field first and closes the dialog after", async (open) => {
    const p = await open("texts");
    await p.click("Open");
    await focused(p, "Leather");
    await p.type("calf");
    await p.key("Enter");
    is(await log(p), ["search calf"]);
    await p.key("Escape");
    is(await valueOf(p, "Leather"), "");
    await isShown(p, "css:dialog[open]");
    await p.key("Escape");
    await isGone(p, "css:dialog[open]");
    await focused(p, "Open");
  }),
  test("text area: grows with the text to its limit, and counts what is too much", async (open) => {
    const p = await open("texts");
    const height = () => p.run(() => window.findOne("Notes").offsetHeight);
    const small = await height();
    await p.click("Notes");
    await p.key("Enter", { times: 3 });
    const larger = await height();
    assert(larger > small + 30, `${small} ${larger}`);
    await p.key("Enter", { times: 10 });
    const most = await height();
    assert(most < small + 80, `${small} ${most}`);
    await p.until(() => document.querySelector("[role=alert]:not(:empty)")?.textContent === "4 characters too many." || [...document.querySelectorAll("[role=alert]")].some((e) => /characters too many/.test(e.textContent)));
    is((await p.ax("Notes")).invalid, "true");
  }),
  test("code: one field, a pasted code with a dash, and once complete", async (open) => {
    const p = await open("picks");
    is(await count(p, "[inputmode=numeric]"), 1);
    await p.click("Code");
    await p.type("48x2");
    is(await valueOf(p, "Code"), "482");
    await p.key("Backspace");
    is(await valueOf(p, "Code"), "48");
    await p.key("Backspace", { times: 2 });
    await p.cdp("Input.insertText", { text: "482-913" });
    is(await valueOf(p, "Code"), "482913");
    is(await log(p), ["code 482913"]);
  }),
];

export const picks = [
  test("radio: arrows choose, what is off is skipped, one stop for Tab", async (open) => {
    const p = await open("picks");
    await p.key("Tab");
    await focused(p, "Shop");
    await p.key("ArrowDown");
    is(await log(p), ["visit post"]);
    await p.key("Tab");
    await focused(p, "Mon");
    const group = await p.ax("css:[role=radiogroup]");
    is([group.role, group.name, group.description], ["radiogroup", "Visit", "One hour."]);
  }),
  test("toggles: the arrows move, only a press presses, and Tab comes back to the same one", async (open) => {
    const p = await open("picks");
    await p.click("Shop");
    await log(p);
    await p.key("Tab");
    await p.key("ArrowRight");
    await focused(p, "Tue");
    is(await log(p), []);
    await p.key("Enter");
    await p.key("ArrowLeft");
    await p.key(" ");
    is(await log(p), ["days Tue", "days Mon+Tue"]);
    await p.key("Tab");
    await p.key("Shift+Tab");
    await focused(p, "Mon");
    is((await p.ax("Mon")).pressed, "true");
  }),
  test("select: several, the list stays open, and Tab goes on", async (open) => {
    const p = await open("picks");
    await p.click("Fruits");
    await isShown(p, "css:[role=listbox]");
    await p.key("End");
    await p.key("Enter");
    await p.key("Home");
    await p.key("Enter");
    is(await log(p), ["many apple+élderberry", "many élderberry"]);
    is(await p.run(() => document.querySelector("[role=listbox]").getAttribute("aria-multiselectable")), "true");
    is(await p.run(() => [...document.querySelectorAll("[role=option][aria-selected=true]")].map((e) => e.textContent)), ["Élderberry"]);
    await p.key("Tab");
    await focused(p, "After");
    await isGone(p, "css:[role=listbox]");
    is(await log(p), []);
  }),
];

export const combobox = [
  test("combobox: typing finds without accents, Enter chooses, Escape takes the text back", async (open) => {
    const p = await open("combos");
    await p.key("Tab");
    is(await valueOf(p, "Fruit"), "Banana");
    await p.key("ArrowDown");
    is(await activeRow(p), "Banana");
    await p.run(() => document.activeElement.select());
    await p.type("eld");
    is(await activeRow(p), "Élderberry");
    await p.key("Enter");
    is(await log(p), ["fruit élderberry"]);
    is(await valueOf(p, "Fruit"), "Élderberry");
    await isGone(p, "css:[role=listbox]");
    await p.type("x");
    await p.key("Escape");
    is(await valueOf(p, "Fruit"), "Élderberry");
    is(await log(p), []);
    await p.run(() => document.activeElement.select());
    await p.key("Backspace");
    is(await log(p), ["fruit null"].map((x) => x.replace("null", "")));
    const said = await p.ax("Fruit");
    is([said.role, said.name, said.description, said.expanded], ["combobox", "Fruit", "Pick one.", true]);
  }),
  test("combobox: leaving without choosing changes nothing", async (open) => {
    const p = await open("combos");
    await p.click("Fruit");
    await p.type("zzz");
    await isShown(p, "Nothing found.");
    await p.click("After");
    await isGone(p, "Nothing found.");
    is(await valueOf(p, "Fruit"), "Banana");
    is(await log(p), []);
  }),
  test("combobox: 10,000 options, few drawn, and it opens at the chosen one", async (open) => {
    const p = await open("combos");
    await p.click("Town");
    await isShown(p, "Town 5000");
    assert((await count(p, "[role=option]")) < 40);
    const inside = await p.run(() => { const a = document.getElementById(document.activeElement.getAttribute("aria-activedescendant")); const [r, l] = [a.getBoundingClientRect(), document.querySelector("[role=listbox]").getBoundingClientRect()]; return [a.textContent, a.getAttribute("aria-posinset"), a.getAttribute("aria-setsize"), r.top >= l.top && r.bottom <= l.bottom]; });
    is(inside, ["Town 5000", "5001", "10000", true]);
    await p.run(() => document.activeElement.select());
    await p.type("9999");
    await p.key("Enter");
    is(await log(p), ["town 9999"]);
  }),
  test("combobox: several, the arrow keys go into the chosen ones, and something new can be made", async (open) => {
    const p = await open("combos");
    await p.click("Some");
    await p.type("ap");
    await p.key("Enter");
    await p.type("che");
    await p.key("Enter");
    is(await log(p), ["some apple", "some apple+cherry"]);
    await isShown(p, "css:[role=listbox]");
    await p.key("Escape");
    await isGone(p, "css:[role=listbox]");
    await p.key("ArrowLeft", { times: 2 });
    await focused(p, "Apple, remove");
    await p.key("Delete");
    await focused(p, "Cherry, remove");
    is(await log(p), ["some cherry"]);
    await p.key("ArrowRight");
    await focused(p, "Some");
    await p.key("Backspace");
    is(await log(p), ["some "]);
    await p.type("Quince");
    await p.key("Enter");
    is(await log(p), ["create Quince"]);
  }),
  test("combobox: a late answer to an old question is not shown, and a failed one can be asked again", async (open) => {
    const p = await open("combos");
    await p.click("Far");
    await isShown(p, "all one");
    await p.type("a");
    await p.sleep(220);
    await p.type("b");
    await isShown(p, "ab one");
    await p.sleep(400);
    is(await p.run(() => [...document.querySelectorAll("[role=option]")].map((e) => e.textContent)), ["ab one", "ab two"]);
    assert((await log(p)).includes("stopped a"));
    await p.run(() => document.activeElement.select());
    await p.cdp("Input.insertText", { text: "broken" });
    await isShown(p, "Try again");
    await p.click("Try again");
    await isShown(p, "broken one");
    await focused(p, "Far");
    await p.key("Enter");
    assert((await log(p)).includes("far broken one"));
  }),
];

export const things = [
  test("tags: Enter and commas end one, the same word twice is refused, what was refused stays", async (open) => {
    const p = await open("things");
    await p.click("Words");
    await p.type("Oxford,");
    await p.type("welt");
    await p.key("Enter");
    is(await log(p), ["tags Derby+Oxford", "tags Derby+Oxford+welt"]);
    await p.type("derby");
    await p.key("Enter");
    await isShown(p, "derby is there already.");
    is(await valueOf(p, "Words"), "derby");
    is((await p.ax("Words")).name, "Words");
    await p.key("Backspace", { times: 5 });
    await isGone(p, "derby is there already.");
    await p.key("Backspace");
    is(await log(p), ["tags Derby+Oxford"]);
  }),
  test("range: keys keep the distance, a press takes the nearer end, the middle moves both", async (open) => {
    const p = await open("things");
    await p.run(() => window.findOne("Price, from").focus());
    await p.key("End");
    is(await log(p), ["range 50-60", "commit 50-60"]);
    await p.key("Home");
    await log(p);
    const box = await p.find("css:[role=group][aria-label=Price] > div");
    const at = (v) => box.left + 10 + (v / 100) * (box.width - 20);
    await p.move(at(90), box.y);
    await p.down();
    is((await log(p)).at(-1), "range 0-90");
    await p.move(at(80), box.y, 4);
    await p.up();
    is((await log(p)).at(-1), "commit 0-80");
    await p.move(at(40), box.y);
    await p.down();
    await p.move(at(50), box.y, 4);
    await p.key("Escape");
    is((await log(p)).at(-1), "range 0-80");
    await p.up();
    await p.move(at(40), box.y);
    await p.down();
    await p.move(at(90), box.y, 4);
    await p.up();
    is((await log(p)).at(-1), "commit 20-100");
    const said = await p.ax("Price, to");
    is([said.role, said.valuetext], ["slider", "€ 100"]);
  }),
  test("range: right to left turns it round", async (open) => {
    const p = await open("things", { rtl: true });
    await p.run(() => window.findOne("Price, from").focus());
    await p.key("ArrowLeft");
    is((await log(p))[0], "range 21-60");
    const [from, to] = [await p.find("Price, from"), await p.find("Price, to")];
    assert(from.x > to.x);
  }),
  test("colour: reads hex and oklch, says what it cannot read, and the keys move in the field of colours", async (open) => {
    const p = await open("things");
    await p.click("Dye");
    await p.run(() => document.activeElement.select());
    await p.cdp("Input.insertText", { text: "oklch(1 0 0)" });
    await p.key("Enter");
    is(await log(p), ["dye #FFFFFF"]);
    await p.run(() => document.activeElement.select());
    await p.type("red shoe");
    await p.key("Enter");
    await isShown(p, "Write a colour such as #531C26 or oklch(0.3 0.08 15).");
    is(await log(p), []);
    await p.click("css:[aria-label^='Look for a colour']");
    await isShown(p, "Saturation and brightness");
    await p.run(() => window.findOne("Saturation and brightness").focus());
    await p.key("Shift+ArrowDown");
    is(await log(p), ["dye #E6E6E6"]);
    await p.click("Whisky");
    is(await log(p), ["dye #B56A17"]);
  }),
  test("files: dropped ones are checked for kind and size, and the reason is said", async (open) => {
    const p = await open("things");
    await p.run(() => {
      const data = new DataTransfer();
      data.items.add(new File(["x"], "foot.png", { type: "image/png" }));
      data.items.add(new File(["x"], "order.pdf", { type: "" }));
      data.items.add(new File(["x"], "run.exe", { type: "application/x-msdownload" }));
      data.items.add(new File([new Uint8Array(2000)], "large.png", { type: "image/png" }));
      const zone = document.querySelector("[role=group][aria-label=Photographs]");
      for (const type of ["dragenter", "dragover", "drop"]) zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
    });
    is(await log(p), ["files foot.png+order.pdf"]);
    await isShown(p, "run.exe: This kind of file is not taken here.");
    await isShown(p, "large.png: 2.0 kB is too large. The most is 1.0 kB.");
  }),
];

export const forms = [
  test("form: the first field that is wrong has the focus, and it is right again as soon as it is", async (open) => {
    const p = await open("forms");
    await p.click("Send");
    await focused(p, "Name");
    is((await p.ax("Name")).description, "Write a name.");
    is(await log(p), []);
    await p.type("Ines");
    await p.until(() => window.findOne("Name").getAttribute("aria-invalid") === null);
    is((await p.ax("Email")).invalid, "true");
    await p.key("Tab");
    await p.type("i@m.org");
    await p.key("Enter");
    await focused(p, "Leather");
    await p.key(" ");
    await p.click("Send");
    await isShown(p, "It is on its way");
    is(await log(p), ["sent Ines"]);
  }),
  test("form: what the server says lands on its field, and it is sent once", async (open) => {
    const p = await open("forms");
    const fill = async (name) => {
      await p.click("Name");
      await p.run(() => document.activeElement.select());
      await p.type(name);
    };
    await fill("Taken");
    await p.click("Email");
    await p.type("i@m.org");
    await p.click("Leather");
    await p.run(() => { const f = document.querySelector("form"); f.requestSubmit(); f.requestSubmit(); });
    await focused(p, "Email");
    is((await p.ax("Email")).description, "Someone has this address.");
    is(await log(p), ["sent Taken"]);
    await fill("Closed");
    await p.key("Enter");
    await focused(p, "The workshop is closed.");
    await fill("Ines");
    await isGone(p, "The workshop is closed.");
    await p.key("Enter");
    await isShown(p, "It is on its way");
  }),
];
