// A small driver for the Chrome that is installed, over its debugging protocol. Input is real: trusted events with
// hit testing, focus and default actions, as from a person.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PLACES = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
];

const KEYS = {
  Enter: [13, "\r"], Tab: [9], Escape: [27], Backspace: [8], Delete: [46], Home: [36], End: [35], PageUp: [33], PageDown: [34],
  ArrowLeft: [37], ArrowUp: [38], ArrowRight: [39], ArrowDown: [40], F6: [117], F10: [121], " ": [32, " "],
};
const SPECIAL_CODES = { " ": "Space", "/": "Slash", ".": "Period", "-": "Minus" };

export async function launch({ args = [] } = {}) {
  const path = PLACES.find((p) => p && existsSync(p));
  if (!path) throw new Error("No Chrome found. Set CHROME to its path.");
  const profile = mkdtempSync(join(tmpdir(), "ui-chrome-"));
  const child = spawn(path, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", ...args, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((done, fail) => {
    let text = "";
    child.stderr.on("data", (d) => {
      text += d;
      const found = /ws:\/\/\S+/.exec(text);
      if (found) done(found[0]);
    });
    child.on("exit", () => fail(new Error(`Chrome did not start: ${text.slice(0, 400)}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((done) => socket.addEventListener("open", done, { once: true }));
  let counter = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.addEventListener("message", ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const { done, fail, method } = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result);
    } else listeners.get(m.sessionId)?.(m);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      const id = ++counter;
      waiting.set(id, { done, fail, method });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function open(url, { width = 1000, height = 800, dpr = 1, touch = false, scheme = "light", reduced = false } = {}) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId, width, height });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const cdp = (method, params) => send(method, params, sessionId);
    const errors = [];
    const events = [];
    const hooks = new Set();
    listeners.set(sessionId, (m) => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
      events.push(m);
      for (const hook of hooks) hook(m);
    });
    await Promise.all([cdp("Page.enable"), cdp("Runtime.enable")]);
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: touch });
    // Off screen a page has no focus of its own, and `:focus` would never match.
    await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
    if (touch) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }, { name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }] });

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    async function run(fn, ...args) {
      const expression = `(${fn})(...${JSON.stringify(args)})`;
      const { result, exceptionDetails } = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: false });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    }
    async function until(fn, ...args) {
      const end = Date.now() + 3000;
      let last;
      while (Date.now() < end) {
        last = await run(fn, ...args).catch((e) => ((last = e), undefined));
        if (last) return last;
        await sleep(15);
      }
      throw new Error(`Waited three seconds for ${String(fn).slice(0, 200)} ${JSON.stringify(args)}`);
    }
    const goto = async (to) => {
      const loaded = new Promise((done) => {
        const hook = (m) => m.method === "Page.loadEventFired" && (hooks.delete(hook), done());
        hooks.add(hook);
      });
      await cdp("Page.navigate", { url: to });
      await loaded;
    };

    let held = 0;
    let at = { x: 0, y: 0 };
    let buttons = 0;
    const mouse = (type, more = {}) => cdp("Input.dispatchMouseEvent", { type, ...at, buttons, modifiers: held, ...more });
    const page = {
      cdp, run, until, goto, sleep, errors, events,
      close: () => send("Target.disposeBrowserContext", { browserContextId }),
      /** Middle of the element that has this text or name, or fits the selector. */
      async find(what, { dx = 0.5, dy = 0.5 } = {}) {
        return page.until((what, dx, dy) => {
          const el = window.findOne(what);
          if (!el) return null;
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
          const b = el.getBoundingClientRect();
          return b.width ? { x: b.left + b.width * dx, y: b.top + b.height * dy, left: b.left, top: b.top, width: b.width, height: b.height, right: b.right, bottom: b.bottom } : null;
        }, what, dx, dy);
      },
      async move(x, y, steps = 1) {
        const from = at;
        for (let i = 1; i <= steps; i++) {
          at = { x: from.x + ((x - from.x) * i) / steps, y: from.y + ((y - from.y) * i) / steps };
          await mouse("mouseMoved", { button: buttons ? "left" : "none" });
        }
      },
      hover: async (what, o) => { const p = await page.find(what, o); await page.move(p.x, p.y, 2); return p; },
      async down(button = "left") { buttons = button === "right" ? 2 : 1; await mouse("mousePressed", { button, clickCount: 1 }); },
      async up(button = "left") { buttons = 0; await mouse("mouseReleased", { button, clickCount: 1 }); },
      async click(what, o) { await page.hover(what, o); await page.down(o?.button); await page.up(o?.button); },
      async doubleClick(what) {
        await page.click(what);
        buttons = 1;
        await mouse("mousePressed", { button: "left", clickCount: 2 });
        buttons = 0;
        await mouse("mouseReleased", { button: "left", clickCount: 2 });
      },
      wheel: (deltaY) => mouse("mouseWheel", { deltaX: 0, deltaY }),
      async key(name, { times = 1 } = {}) {
        const parts = name.split("+").filter(Boolean);
        const key = name.endsWith("+") ? "+" : parts.pop();
        const flags = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };
        const modifiers = parts.reduce((m, p) => m | flags[p], 0);
        const [code, text = key.length === 1 ? key : undefined] = KEYS[key] ?? [/^[a-z0-9]$/i.test(key) ? key.toUpperCase().charCodeAt(0) : 0];
        const event = { key, code: SPECIAL_CODES[key] ?? (/^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : key), windowsVirtualKeyCode: code, modifiers };
        for (let i = 0; i < times; i++) {
          await cdp("Input.dispatchKeyEvent", { type: text && !(modifiers & 6) ? "keyDown" : "rawKeyDown", ...event, ...(text && !(modifiers & 6) && { text }) });
          await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...event });
        }
      },
      async type(text) { for (const c of text) await page.key(c); },
      hold: (flags) => { held = flags; },
      touch: (type, points = []) => cdp("Input.dispatchTouchEvent", { type, touchPoints: points }),
      async tap(what, o) { const p = await page.find(what, o); await page.touch("touchStart", [{ x: p.x, y: p.y }]); await page.touch("touchEnd"); return p; },
      /** A finger, from one place to another, in real time. */
      async swipe(from, to, { ms = 120, hold = 0 } = {}) {
        await page.touch("touchStart", [from]);
        const steps = Math.max(2, Math.round(ms / 12));
        for (let i = 1; i <= steps; i++) {
          await page.touch("touchMove", [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]);
          await sleep(12);
        }
        if (hold) await sleep(hold);
        await page.touch("touchEnd");
      },
      focus: () => run(() => window.nameOf(document.activeElement)),
      /** What a screen reader is told about an element. */
      async ax(what) {
        const { result } = await cdp("Runtime.evaluate", { expression: `window.findOne(${JSON.stringify(what)})` });
        if (!result.objectId) throw new Error(`Nothing found for ${what}`);
        const said = await run((what) => window.findOne(what).getAttribute("aria-valuetext"), what);
        const { nodes } = await cdp("Accessibility.getPartialAXTree", { objectId: result.objectId, fetchRelatives: false });
        const [node] = nodes;
        return { role: node.role?.value, name: node.name?.value, description: node.description?.value, ignored: node.ignored, ...Object.fromEntries((node.properties ?? []).map((p) => [p.name, p.value.value])), ...(said && { valuetext: said }) };
      },
      async shot(file, clip) {
        const { data } = await cdp("Page.captureScreenshot", { format: "png", ...(clip && { clip: { scale: 1, ...clip } }) });
        const { writeFileSync } = await import("node:fs");
        writeFileSync(file, Buffer.from(data, "base64"));
      },
    };
    if (url) await goto(url);
    return page;
  }
  return {
    open, send,
    async close() {
      const gone = new Promise((done) => child.on("exit", done));
      child.kill();
      await gone;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
