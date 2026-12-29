import assert from "node:assert/strict";
import { alone, is, isGone, isShown, log, test } from "./tools.mjs";

/**
 * Starts something, keeps the page busy for a while, and counts the different pictures that the screen showed in that
 * time. Only what the browser moves by itself makes any.
 */
async function picturesWhileBusy(p, start, ...args) {
  const frames = [];
  const read = setInterval(() => {
    for (const e of p.events.splice(0)) if (e.method === "Page.screencastFrame") {
      frames.push({ at: e.params.metadata.timestamp * 1000, picture: e.params.data });
      p.cdp("Page.screencastFrameAck", { sessionId: e.params.sessionId }).catch(() => undefined);
    }
  }, 2);
  await p.cdp("Page.startScreencast", { format: "png", maxWidth: 500, maxHeight: 400 });
  await p.sleep(150);
  const [from, to] = await p.run(`(...args) => new Promise((done) => {
    (${start})(...args);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
      const from = Date.now();
      while (Date.now() - from < 490);
      done([from, Date.now()]);
    })));
  })`, ...args);
  await p.sleep(250);
  clearInterval(read);
  await p.cdp("Page.stopScreencast");
  // Pictures that were done before it got busy can still be on their way to the screen, so it counts a little later.
  return new Set(frames.filter((f) => f.at > from + 100 && f.at < to - 5).map((f) => f.picture)).size;
}
const placeOf = (p, box) => p.run((box) => new DOMMatrix(getComputedStyle(document.querySelector(`[data-box=${box}]`)).transform).m41, box);

export const motion = [
  alone("motion: a glide goes on while the page is busy", async (open) => {
    const p = await open("movers");
    const seen = await picturesWhileBusy(p, () => window.movers.glide.to(600, { duration: 1 }));
    // Twenty-four would be all of them. A shared machine draws fewer. What a script moves makes one at most.
    assert(seen >= 3, `${seen} pictures`);
  }),
  alone("motion: what a script moves stands still while the page is busy, so the others are counted rightly", async (open) => {
    const p = await open("movers");
    const seen = await picturesWhileBusy(p, () => window.movers.spring.to(600, { duration: 1 }));
    assert(seen <= 1, `${seen} pictures`);
  }),
  alone("motion: a sheet, a dialog and a menu go on while the page is busy", async (open) => {
    for (const what of ["Sheet", "Dialog", "Menu"]) {
      const p = await open("moving", { width: 500, height: 400 });
      const seen = await picturesWhileBusy(p, (what) => {
        // Slower, so that it is still on its way when the page gets busy.
        window.findOne(what).click();
        requestAnimationFrame(() => { for (const a of document.getAnimations()) a.playbackRate = 0.2; });
      }, what);
      assert(seen >= 3, `${what}: ${seen} pictures`);
    }
  }),
  test("motion: caught on its way, turned round with its speed, and where it says it is", async (open) => {
    const p = await open("movers");
    for (const kind of ["glide", "spring"]) {
      const way = await p.run(async (kind) => {
        const m = window.movers[kind];
        const frame = () => new Promise(requestAnimationFrame);
        const box = document.querySelector(`[data-box=${kind}]`);
        const drawn = () => new DOMMatrix(getComputedStyle(box).transform).m41;
        m.to(400, { duration: 0.5 });
        while (m.value < 120) await frame();
        const off = Math.abs(m.value - drawn());
        // Turned round: it goes a little further first, because it keeps its speed.
        const turned = m.value;
        m.to(0);
        const seen = [];
        while (m.moving) { await frame(); seen.push(m.value); }
        const far = Math.max(...seen);
        m.to(400, { duration: 0.5 });
        while (m.value < 120) await frame();
        m.stop();
        const held = m.value;
        await new Promise((r) => setTimeout(r, 120));
        const stayed = [m.moving, m.value === held, Math.abs(drawn() - held) < 0.5];
        m.set(-30);
        const put = drawn();
        m.to(0, { velocity: -2000 });
        let low = 0;
        while (m.moving) { await frame(); low = Math.min(low, m.value); }
        return { off, further: far > turned, stayed, put, thrown: low < -60, end: drawn(), left: box.getAnimations().length };
      }, kind);
      assert(way.off < 2, `${kind} says it is ${way.off} pixels away from where it is drawn`);
      is({ ...way, off: 0 }, { off: 0, further: true, stayed: [false, true, true], put: -30, thrown: true, end: 0, left: 0 });
    }
  }),
  test("motion: `done` is told once, and not when something else took it", async (open) => {
    const p = await open("movers");
    is(await p.run(async () => {
      const told = [];
      const m = window.movers.glide;
      m.to(300, { done: () => told.push("first") });
      await new Promise((r) => setTimeout(r, 60));
      await new Promise((done) => m.to(100, { done: () => { told.push("second"); done(); } }));
      m.to(100, { done: () => told.push("there already") });
      return [told, m.value];
    }), [["second", "there already"], 100]);
    is(Math.round(await placeOf(p, "glide")), 100);
  }),
  test("motion: with reduced motion everything is there at once", async (open) => {
    const p = await open("movers", { reduced: true });
    is(await p.run(() => {
      const told = [];
      for (const m of Object.values(window.movers)) m.to(200, { done: () => told.push(m.value) });
      return told;
    }), [200, 200]);
    is([await placeOf(p, "glide"), await placeOf(p, "spring")], [200, 200]);
    const all = await open("moving", { reduced: true });
    for (const what of ["Sheet", "Dialog", "Menu", "Popover", "Two"]) {
      const moving = await all.run(async (what) => {
        window.findOne(what).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return document.getAnimations().filter((a) => a.playState === "running" && a.effect.getComputedTiming().endTime > 0).length;
      }, what);
      is(moving, 0, what);
      await all.key("Escape");
      await isGone(all, "css:dialog[open]");
    }
  }),
  test("motion: Presence waits for the leaving, and comes back on the way", async (open) => {
    const p = await open("leaving");
    is(await p.run(() => Boolean(window.findOne("Note"))), false);
    await p.click("Turn");
    await isShown(p, "Note");
    is(await p.run(() => document.querySelector("p").matches("[data-open]")), true);
    await p.until(() => !document.getAnimations().length);
    const turned = await p.run(async () => {
      const note = document.querySelector("p");
      window.findOne("Turn").click();
      await new Promise((r) => setTimeout(r, 100));
      window.findOne("Turn").click();
      // React draws in a moment of its own, and the turned transition is a new one.
      while (document.getAnimations().length || !note.matches("[data-open]")) await new Promise(requestAnimationFrame);
      return [note.isConnected, getComputedStyle(note).opacity];
    });
    is(turned, [true, "1"]);
    is(await log(p), []);
    await p.click("Turn");
    await isGone(p, "Note");
    is(await log(p), ["gone"]);
  }),
];
