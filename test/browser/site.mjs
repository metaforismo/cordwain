import { readFileSync } from "node:fs";
import { contrast, faults } from "./checks.mjs";
import { is, isGone, isShown, test } from "./tools.mjs";

// The site is built once, so its tests run once, not in both ways.
const site = (name, run) => ({ ...test(`site: ${name}`, (open) => run((slug, options) => open(slug, { site: true, ...options }))), once: true });
const settled = (p) => p.until(() => Boolean(document.querySelector("h1")) && document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity));
const wear = (p, theme) => p.run((theme) => { document.documentElement.dataset.theme = theme; }, theme);
const go = async (p, slug) => {
  await p.run((slug) => { document.querySelector(`a[href="./${slug}.html"]`).click(); }, slug);
  // The example is there, and it is the one of this page: the code of a page comes by itself.
  await p.until((slug) => location.pathname.endsWith(`/${slug}.html`) && document.querySelector("h1").textContent.toLowerCase() === slug.replaceAll("-", "") && document.querySelector("section[aria-label=Example]") !== null, slug);
};

const GROUPS = [...readFileSync(new URL("../../site/tools/pages.ts", import.meta.url), "utf8").match(/GROUPS = \[([^;]*)\]/)[1].matchAll(/\["[a-z]+", "([^"]+)"\]/g)].map((m) => m[1]);
/** Every part in every theme, in the way a person goes: from page to page, without a load. In sixths, so that one test stays short. */
const groups = GROUPS.flatMap((group) => [0, 1, 2, 3, 4, 5].map((sixth) => site(`the pages of "${group}" have names, roles and contrast in every theme, ${sixth + 1} of 6`, async (open) => {
  const p = await open("parts", { width: 1300, height: 900 });
  await settled(p);
  const all = await p.run((group) => [...document.querySelectorAll(`nav[aria-label="${group}"] a`)].map((a) => /([a-z-]+)\.html/.exec(a.getAttribute("href"))[1]), group);
  is(all.length > 2, true);
  const wrong = [];
  for (const slug of all.filter((_, i) => i % 6 === sixth)) {
    await wear(p, "light");
    await go(p, slug);
    await settled(p);
    is([slug, await p.run(() => scrollY)], [slug, 0]);
    for (const fault of await faults(p)) wrong.push(`${slug}: ${fault}`);
    for (const theme of ["dark", "fair", "ledger"]) {
      await wear(p, theme);
      await settled(p);
      for (const fault of await contrast(p, "main")) wrong.push(`${slug}, ${theme}: ${fault}`);
    }
  }
  is(wrong, []);
})));

export const pages = [
  ...groups,
  ...["", "parts", "start", "themes", "motion"].map((slug) => site(`${slug || "the front page"} has names, roles and contrast, wide and on a phone`, async (open) => {
    const wrong = [];
    for (const options of [{ width: 1280, height: 900 }, { width: 390, height: 844, touch: true }]) {
      const p = await open(slug, options);
      await settled(p);
      for (const theme of ["light", "dark"]) {
        await wear(p, theme);
        await settled(p);
        for (const fault of await faults(p)) wrong.push(`${options.width}, ${theme}: ${fault}`);
      }
      is(await p.run(() => document.documentElement.scrollWidth - innerWidth), 0);
    }
    is([...new Set(wrong)], []);
  })),
  site("the check finds what is wrong", async (open) => {
    const p = await open("start");
    await settled(p);
    await p.run(() => {
      const main = document.querySelector("main");
      main.insertAdjacentHTML("beforeend", `<section id="bad"><button></button><img src="data:," alt=""><span role="img"></span><p style="color:#999;background:#fff">Too weak</p><div aria-hidden="true"><button>Hidden stop</button></div><div role="option">Alone</div><input aria-labelledby="nobody"><h5>Skips</h5><button>Outer<a href="#x">Inner</a></button><span role="checkbox" tabindex="2">Says nothing</span></section>`);
    });
    const found = (await faults(p)).join("\n");
    for (const words of ["A button has no name", "A image has no name", "Contrast 2.85", "Tab stops at something hidden", "A option stands alone", "aria-labelledby leads to nothing", "A heading skips a level", "One control inside another", "does not say aria-checked", "jumps the order of Tab"]) is([words, found.includes(words)], [words, true]);
    is((await faults(p, "header")), []);
  }),
];

export const ways = [
  site("links go without a load, back goes back, and an address that is not there says so", async (open) => {
    const p = await open("");
    await settled(p);
    await p.run(() => { window.same = true; });
    await p.click("css:a[href='./parts.html']");
    await p.until(() => document.querySelector("h1").textContent === "All parts");
    await go(p, "slider");
    await p.until(() => document.title === "Slider in Cordwain" && document.querySelector("h1").textContent === "Slider");
    await p.run(() => history.back());
    await p.until(() => document.querySelector("h1").textContent === "All parts" && window.same);
    await p.run(() => { history.pushState(null, "", "./sofa.html"); dispatchEvent(new PopStateEvent("popstate")); });
    await p.until(() => document.querySelector("h1").textContent === "There is no page sofa" && document.title === "No such page in Cordwain");
  }),
  site("everything can be found with the keyboard, also a theme", async (open) => {
    const p = await open("button");
    await settled(p);
    // Before anything was pressed, when the focus is on the page itself.
    await p.key("Control+k");
    await isShown(p, "css:dialog[open] input, [role=dialog] input");
    await p.type("calen");
    await p.key("Enter");
    await p.until(() => document.querySelector("h1").textContent === "Calendar");
    await isGone(p, "css:dialog[open] input, [role=dialog] input");
  }),
  site("on a phone the list of parts is a sheet, and goes when one is chosen", async (open) => {
    const p = await open("button", { width: 390, height: 844, touch: true });
    await settled(p);
    await p.tap("css:main button");
    await isShown(p, "css:dialog[open] a[href='./form.html'], [role=dialog] a[href='./form.html']");
    await p.run(() => (document.querySelector("dialog[open] a[href='./form.html'], [role=dialog] a[href='./form.html']")).click());
    await p.until(() => document.querySelector("h1").textContent === "Form");
    await isGone(p, "css:dialog[open] a[href='./form.html'], [role=dialog] a[href='./form.html']");
  }),
  site("the bench turns the example round and puts it into another theme", async (open) => {
    const p = await open("button", { width: 1280 });
    await settled(p);
    await isShown(p, "css:[aria-label=Example] button");
    const before = await p.run(() => getComputedStyle(document.querySelector("[aria-label=Example] button")).backgroundColor);
    await p.run(() => [...document.querySelectorAll("[aria-label=Example] [role=radio], [aria-label=Example] label")].find((e) => e.textContent.trim() === "Dark").click());
    await p.until((before) => getComputedStyle(document.querySelector("[aria-label=Example] button")).backgroundColor !== before && Boolean(document.querySelector("[aria-label=Example] [data-theme=dark]")), before);
    await p.run(() => document.querySelector("[aria-label=Example] [role=switch]").click());
    await isShown(p, "css:[aria-label=Example] [dir=rtl]");
  }),
];

export const front = [
  site("a vat colours the whole page, and a colour that is none is said", async (open) => {
    const p = await open("", { width: 1280, height: 900 });
    await settled(p);
    const main = () => p.run(() => getComputedStyle([...document.querySelectorAll("button")].find((b) => b.textContent === "Go on to pay")).backgroundColor);
    const before = await main();
    await p.run(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Harbour").click());
    await p.until((before) => getComputedStyle([...document.querySelectorAll("button")].find((b) => b.textContent === "Go on to pay")).backgroundColor !== before, before);
    is(await faults(p, "main"), []);
    await p.run(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Cordovan").click());
    await p.until((before) => getComputedStyle([...document.querySelectorAll("button")].find((b) => b.textContent === "Go on to pay")).backgroundColor === before, before);
  }),
  site("the price of the booking follows what is chosen", async (open) => {
    const p = await open("", { width: 1280, height: 900 });
    await settled(p);
    const price = () => p.run(() => [...document.querySelectorAll("strong, b, output, span, p")].map((e) => e.textContent).find((t) => /^[\u2066]?€ \d+[\u2069]?$/.test(t)));
    await p.until(() => document.body.textContent.includes("€ 282"));
    await p.run(() => [...document.querySelectorAll("label, [role=radio]")].find((e) => e.textContent.startsWith("Couchette")).click());
    await p.until(() => document.body.textContent.includes("€ 142"));
    is(typeof (await price()), "string");
  }),
  site("a thrown tag lands at the other end, also when the page is frozen on the way", async (open) => {
    const p = await open("motion", { width: 1280, height: 900 });
    await settled(p);
    const at = () => p.run(() => [...document.querySelectorAll("div")].findLast((d) => d.textContent === "Throw me").getBoundingClientRect().x);
    const rest = await at();
    const press = (name) => p.run((name) => [...document.querySelectorAll("button")].find((b) => b.textContent === name).click(), name);
    await press("Send it over");
    await p.until((rest) => [...document.querySelectorAll("div")].findLast((d) => d.textContent === "Throw me").getBoundingClientRect().x > rest + 500 && document.getAnimations().every((a) => a.playState !== "running"), rest);
    await press("Send it, then freeze the page");
    await p.until((rest) => Math.abs([...document.querySelectorAll("div")].findLast((d) => d.textContent === "Throw me").getBoundingClientRect().x - rest) < 1, rest);
  }),
];

/** What is above the page is only there once it is opened: by its first button, its field, or a right click. */
const OPENED = ["menu", "dialog", "alert-dialog", "sheet", "popover", "command-palette", "toaster", "select", "combobox", "date-picker", "date-range-picker", "color-field", "menubar", "tooltip", "context-menu", "navigation-menu"];
export const opened = [0, 1, 2, 3].map((part) => site(`what opens has names, roles and contrast too, ${part + 1} of 4`, async (open) => {
  const wrong = [];
  for (const slug of OPENED.filter((_, i) => i % 4 === part)) {
    const p = await open(slug, { width: 1300, height: 900 });
    await settled(p);
    await isShown(p, "css:section[aria-label=Example]");
    const before = await p.run(() => document.querySelectorAll("*").length);
    const spot = await p.run((slug) => {
      const stage = document.querySelector("section[aria-label=Example] h2").parentElement.nextElementSibling;
      const what = { "context-menu": "[tabindex], strong, h3", "color-field": "button", combobox: "input, button", "navigation-menu": "button" }[slug] ?? "button, [role=combobox]";
      const r = stage.querySelector(what).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, slug);
    await p.move(spot.x, spot.y, 2);
    if (slug !== "tooltip") {
      const button = slug === "context-menu" ? "right" : "left";
      await p.down(button);
      await p.up(button);
    }
    await p.until((before) => document.querySelectorAll("*").length > before, before);
    for (const theme of ["light", "dark"]) {
      await wear(p, theme);
      await settled(p);
      for (const fault of await faults(p)) wrong.push(`${slug}, ${theme}: ${fault}`);
    }
  }
  is(wrong, []);
}));
