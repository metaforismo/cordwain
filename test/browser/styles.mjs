import assert from "node:assert/strict";
import { colour } from "./tokens.mjs";
const test = (name, run) => ({ name, run });
const is = assert.deepEqual;

/** Every computed value of every element, before and after a change. */
const read = (p) => p.run(() => {
  const out = {};
  for (const el of document.querySelectorAll("#root [id]")) {
    for (const pseudo of [null, "::before"]) {
      const style = getComputedStyle(el, pseudo);
      out[el.id + (pseudo ?? "")] = Object.fromEntries([...style].filter((n) => !/^--(ui|x|u)-/.test(n)).map((n) => [n, style.getPropertyValue(n)]));
    }
  }
  return out;
});
const differences = (a, b) => Object.keys(a).flatMap((id) => Object.keys({ ...a[id], ...b[id] }).filter((k) => a[id]?.[k] !== b[id]?.[k]).map((k) => `${id} ${k}: ${a[id]?.[k]} / ${b[id]?.[k]}`));

export const parity = [
  test("styles: development, build and run time give the same computed values", async (open) => {
    for (const options of [{ width: 1400, scheme: "light" }, { width: 700, scheme: "dark", rtl: true }, { width: 500, scheme: "light", reduced: true, touch: true }]) {
      const pages = await Promise.all(["dev", "built", "runtime"].map((kind) => open("styles", { ...options, kind })));
      const all = await Promise.all(pages.map(async (p) => {
        const first = await read(p);
        await p.run(() => { document.getElementById("more").click(); });
        await p.run(() => new Promise(requestAnimationFrame));
        await p.run(() => document.getElementById("more").click());
        await p.until(() => document.getElementById("b").offsetWidth === 50);
        return [first, await read(p)];
      }));
      for (const i of [0, 1]) {
        is(differences(all[0][i], all[1][i]).slice(0, 5), []);
        is(differences(all[0][i], all[2][i]).slice(0, 5), []);
      }
    }
  }),
  test("styles: the specific beats the general whatever the order, and the app beats the kit", async (open) => {
    const p = await open("styles", { width: 1400 });
    const get = (id, name) => p.run((id, name) => getComputedStyle(document.getElementById(id)).getPropertyValue(name), id, name);
    is([await get("b", "padding-left"), await get("c", "padding-left"), await get("c", "padding-right")], ["20px", "20px", "10px"]);
    is([await get("d", "padding-left"), await get("e", "padding-left")], ["2px", "8px"]);
    is([await get("g", "padding-left"), await get("g", "background-color")], ["40px", colour("warning", "light")]);
    is([await get("c", "margin-top"), await get("e", "background-color")], ["3px", "rgb(255, 255, 255)"]);
  }),
];

export const themes = [
  test("theme: a change renders nothing, and themes nest three deep", async (open) => {
    const p = await open("theme");
    const colours = () => p.run(() => ["out", "in1", "in2", "in3"].map((id) => getComputedStyle(document.getElementById(id)).backgroundColor));
    const [green, red] = [colour("success", "light"), colour("danger", "dark")];
    const before = await p.run(() => window.renders);
    is(await colours(), [green, red, green, red]);
    await p.click("Dark");
    is(await colours(), [red, red, green, red]);
    is(await p.run(() => window.renders), before);
    await p.until(() => Boolean(window.findOne("Theme dark")));
    await p.click("System");
    is(await colours(), [green, red, green, red]);
  }),
  test("theme: the saved one is there before the first paint", async (open) => {
    for (const kind of ["dev", "built"]) {
      const p = await open("theme", { kind });
      await p.click("Dark");
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
        window.seen = [];
        const look = () => { if (document.body) seen.push(getComputedStyle(document.body).backgroundColor); if (seen.length < 30) requestAnimationFrame(look); };
        requestAnimationFrame(look);` });
      await p.goto(await p.run(() => location.href));
      const seen = await p.until(() => window.seen.length >= 10 && window.seen);
      is([...new Set(seen)], [colour("base", "dark")]);
    }
  }),
];
