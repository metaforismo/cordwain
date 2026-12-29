import { count, focused, is, isGone, isShown, log, test } from "./tools.mjs";

const heightOf = (p, text) => p.run((text) => window.findOne(text).closest("[id]").parentElement.getBoundingClientRect().height, text);
const place = (p) => p.run(() => { const e = document.querySelector("[aria-label='Pairs, slides']"); return [Math.round(e.scrollLeft), e.scrollWidth - e.clientWidth]; });
const reaches = (p, x) => p.until((x) => { const e = document.querySelector("[aria-label='Pairs, slides']"); return Math.abs(e.scrollLeft - x) < 1 && !e.style.scrollSnapType; }, x);

export const fold = [
  test("accordion: arrows between headings, one open at a time, what is shut is out of reach", async (open) => {
    const p = await open("fold");
    await p.key("Tab");
    await focused(p, "First");
    await p.key("ArrowUp");
    await focused(p, "Fourth");
    await p.key("ArrowDown");
    await p.key("ArrowDown");
    await focused(p, "Second");
    await p.key("Home");
    await p.key("Tab", { times: 3 });
    // Nothing of what is shut takes the focus on the way.
    await focused(p, "More");
    await p.click("First");
    await p.key("Tab");
    await focused(p, "Inside");
    const says = await p.ax("First");
    is([says.role, says.expanded], ["button", true]);
    is(await count(p, "h3 button"), 4);
    is(await p.run(() => [...document.querySelectorAll("[role=region]")].map((e) => document.getElementById(e.getAttribute("aria-labelledby")).textContent)), ["First"]);
    // The second one goes down while the first one opens.
    await p.until(() => document.getAnimations().length === 0);
    await p.click("Second");
    is(await log(p), ["open a", "open b"]);
    await p.until(() => document.querySelectorAll("[hidden=until-found]").length === 4);
    await p.click("Shut");
    is(await log(p), []);
  }),
  test("collapsible: turned round on its way, it does not jump", async (open) => {
    const p = await open("fold");
    // Held still in the middle, then asked to go back.
    await p.click("More");
    const hold = (ms) => p.run((ms) => document.getAnimations().forEach((a) => { if (a.transitionProperty === "grid-template-rows") { a.pause(); a.currentTime = ms; } }), ms);
    await hold(60);
    const before = await heightOf(p, "Deep");
    await p.click("More");
    await hold(0);
    const after = await heightOf(p, "Deep");
    is(before > 4 && Math.abs(after - before) < 1, true);
    await p.run(() => document.getAnimations().forEach((a) => a.play()));
    await p.until(() => document.querySelectorAll("[hidden=until-found]").length === 5);
    is(await log(p), ["more true", "more false"]);
  }),
  test("collapsible: what the browser finds in it opens it", async (open) => {
    const p = await open("fold");
    await p.run(() => [...document.querySelectorAll("[hidden=until-found]")].at(-1).dispatchEvent(new Event("beforematch")));
    is(await log(p), ["more true"]);
    await isShown(p, "Deep");
  }),
];

export const slides = [
  test("carousel: buttons, what is said, and no buttons when there is nothing to turn", async (open) => {
    const p = await open("slides");
    is((await p.ax("Previous")).disabled, true);
    await p.click("Next");
    await reaches(p, 310);
    is(await p.run(() => document.querySelector("[role=status]").textContent), "2 of 5");
    is(await count(p, "button[aria-label=Next]"), 1);
    const whole = await p.ax("css:section");
    is([whole.role, whole.name], ["region", "Pairs"]);
  }),
  test("carousel: a mouse pulls it, a press in it stays a press", async (open) => {
    const p = await open("slides");
    await p.click("One");
    is(await log(p), ["press One"]);
    const at = await p.find("One");
    await p.move(at.x + 60, at.y + 40);
    await p.down();
    for (let i = 1; i <= 5; i++) {
      await p.move(at.x + 60 - i * 40, at.y + 40);
      await p.sleep(10);
    }
    await p.up();
    // Past the middle of a slide it goes on to the next, however slow the machine moved the hand.
    await p.until(() => { const e = document.querySelector("[aria-label='Pairs, slides']"); return e.scrollLeft >= 310 && !e.style.scrollSnapType; });
    is((await place(p))[0] % 310 === 0 || (await place(p))[0] === (await place(p))[1], true);
    is(await log(p), []);
  }),
  test("carousel: from right to left it goes to the left", async (open) => {
    const p = await open("slides", { rtl: true });
    await p.click("Next");
    await reaches(p, -310);
  }),
];

export const markdown = [
  test("markdown: comes bit by bit, keeps what is finished, and nothing in it runs", async (open) => {
    const p = await open("markdown");
    is(await p.run(() => document.querySelector("strong").textContent), "bold");
    await p.run(() => { window.kept = document.querySelector("h2"); });
    for (let i = 0; i < 6; i++) await p.click("Go on");
    is(await p.run(() => document.querySelector("h2") === window.kept), true);
    is(await p.run(() => [...document.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.rel])), [["link, opens in a new tab", "https://x.example/a", "noopener noreferrer"], ["pic, opens in a new tab", "https://x.example/p.png", "noopener noreferrer"]]);
    is(await count(p, "#root :is(b, img, script)"), 0);
    is(await p.run(() => [...document.querySelectorAll("li")].map((l) => l.textContent)), ["Done: done", "To do: open"]);
    is(await count(p, "[aria-busy]"), 0);
  }),
];

export const said = [
  test("progress, meter, spinner, badge: what a screen reader is told", async (open) => {
    const p = await open("said");
    const [bar, wait, meter] = [await p.ax("css:[role=progressbar]"), await p.ax("css:[aria-label=Waiting]"), await p.ax("css:[role=meter]")];
    is([bar.name, bar.valuetext], ["Cutting", "37%"]);
    is([wait.name, wait.valuetext], ["Waiting", ""]);
    is([meter.name, meter.valuetext], ["Hides", "12 of 40 hides"]);
    is(await p.run(() => [...document.querySelectorAll("[role=status]")].map((e) => e.textContent)), ["Loading the orders"]);
    await isShown(p, "128 unread");
  }),
  test("image: says what it was when it does not come, in the same place", async (open) => {
    const p = await open("said");
    await p.until(() => getComputedStyle(document.querySelector("img")).opacity === "1");
    const box = await p.run(() => document.querySelector("img").parentElement.getBoundingClientRect().height);
    is(box, 100);
    await p.click("Break");
    await isGone(p, "css:img");
    const now = await p.ax("css:[role=img][aria-label='A shoe']");
    is(now.name, "A shoe");
    is(await p.run(() => document.querySelector("[role=img][aria-label='A shoe']").parentElement.getBoundingClientRect().height), 100);
  }),
  test("scroll area: takes the focus only when there is something to scroll", async (open) => {
    const p = await open("said");
    await p.click("Break");
    await p.key("Tab");
    await focused(p, "Rules");
    await p.key("End");
    await p.until(() => document.activeElement.scrollTop > 100);
    is(await p.run(() => window.findOne("Short").tabIndex), -1);
  }),
];
