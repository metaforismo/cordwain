// Compares the sheets in site/sheets with the pictures that were last accepted:
// node test/browser/pictures.mjs [part of a name]     says what changed, and leaves the difference in the temporary folder
// node test/browser/pictures.mjs [part of a name] --accept     takes what it sees now, after somebody has looked at it
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launch } from "./chrome.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const accept = process.argv.includes("--accept");
const wanted = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "";
const kept = here("accepted");
const madeOn = join(kept, "made-on.txt");
// Letters are drawn by the system, so pictures from another one differ everywhere and would say nothing.
if (!accept && existsSync(madeOn) && readFileSync(madeOn, "utf8").trim() !== process.platform) {
  console.log(`Not compared. The accepted pictures were made on ${readFileSync(madeOn, "utf8").trim()}, and this is ${process.platform}.`);
  process.exit(2);
}
const SHEETS = ["core", "data", "dates", "feedback", "forms", "navigation", "rest"];
const jobs = [
  ...SHEETS.flatMap((sheet) => ["light", "dark"].map((theme) => ({ sheet, theme }))),
  ...["fair", "ledger"].flatMap((theme) => ["core", "forms"].map((sheet) => ({ sheet, theme }))),
  { sheet: "core", theme: "light", rtl: true }, { sheet: "navigation", theme: "light", rtl: true },
  { sheet: "core", theme: "light", touch: true, width: 390 }, { sheet: "forms", theme: "light", touch: true, width: 390 },
].map((j) => ({ ...j, name: [j.sheet, j.theme, j.rtl && "rtl", j.touch && "phone"].filter(Boolean).join("-") })).filter((j) => j.name.includes(wanted));
if (!jobs.length) {
  console.log(`No sheet has "${wanted}" in its name.`);
  process.exit(1);
}
mkdirSync(kept, { recursive: true });
const left = mkdtempSync(join(tmpdir(), "cordwain-pictures-"));
const server = await (await createServer({ configFile: here("../../site/vite.config.ts"), logLevel: "warn", cacheDir: join(left, "cache"), server: { port: 0, strictPort: false, hmr: false, watch: null } })).listen();
const base = `http://localhost:${server.httpServer.address().port}/sheets/`;
const chrome = await launch({ args: ["--force-color-profile=srgb", "--disable-lcd-text", "--hide-scrollbars"] });

/** Always the same morning, and nothing in between. */
const STILL = `{
  const Real = Date, now = Real.UTC(2026, 11, 29, 9, 41);
  globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
}`;
async function picture({ sheet, theme, rtl, touch, width = 1160 }) {
  const page = await chrome.open(null, { width, height: 900, dpr: 1, touch: Boolean(touch) });
  await page.cdp("Emulation.setTimezoneOverride", { timezoneId: "Europe/Vienna" });
  await page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: STILL });
  await page.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await page.goto(`${base}?s=${sheet}&theme=${theme}${rtl ? "&rtl" : ""}`);
  for (let i = 0; !(await page.run(() => document.querySelector("#root")?.childElementCount > 0)); i++) {
    if (i > 150) throw new Error(`It drew nothing. ${page.errors.join(" | ").slice(0, 500)}`);
    await page.sleep(200);
  }
  await page.run(async () => {
    document.head.append(Object.assign(document.createElement("style"), { textContent: "*{caret-color:transparent!important}" }));
    await document.fonts.ready;
    // One that waits until it is scrolled to would never answer.
    await Promise.all([...document.images].map((i) => { i.loading = "eager"; return Promise.race([i.decode().catch(() => undefined), new Promise((done) => setTimeout(done, 2000))]); }));
  });
  await page.sleep(300);
  const height = await page.run(() => {
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = 0; }
    return document.documentElement.scrollHeight;
  });
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: Boolean(touch) });
  await page.sleep(300);
  const { data } = await page.cdp("Page.captureScreenshot", { format: "png" });
  await page.close();
  return data;
}

/** In the browser, which can read and write pictures already. */
async function compare(page, before, now) {
  return page.run(async (before, now) => {
    const read = async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const write = async (data) => { const c = Object.assign(document.createElement("canvas"), { width: data.width, height: data.height }); c.getContext("2d").putImageData(data, 0, 0); return c.toDataURL("image/webp", 1).split(",")[1]; };
    const b = await read(now);
    const packed = await write(b);
    if (!before) return { packed };
    const a = await read(before);
    if (a.width !== b.width || a.height !== b.height) return { packed, size: `${a.width} by ${a.height} before, ${b.width} by ${b.height} now` };
    let count = 0;
    let [x0, y0, x1, y1] = [Infinity, Infinity, 0, 0];
    const shown = new ImageData(b.width, b.height);
    for (let i = 0; i < a.data.length; i += 4) {
      const off = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
      const grey = 200 + b.data[i + 1] * 0.2;
      shown.data.set(off > 12 ? [220, 0, 40, 255] : [grey, grey, grey, 255], i);
      if (off <= 12) continue;
      count++;
      const [x, y] = [(i / 4) % a.width, Math.floor(i / 4 / a.width)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    return { packed, count, where: count ? `${x0},${y0} to ${x1},${y1}` : "", shown: count ? await write(shown) : null };
  }, before, now);
}

let changed = 0;
const table = await chrome.open("about:blank", { width: 400, height: 300, dpr: 1 });
const queue = [...jobs];
await Promise.all([1, 2, 3].map(async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const file = join(kept, `${job.name}.webp`);
    try {
      const now = await picture(job);
      const old = existsSync(file) ? `data:image/webp;base64,${readFileSync(file, "base64")}` : null;
      const { packed, size, count, where, shown } = await compare(table, old, `data:image/png;base64,${now}`);
      const same = old && !size && count === 0;
      if (accept) {
        if (!same) writeFileSync(file, Buffer.from(packed, "base64"));
        console.log(`${same ? "same    " : "accepted"} ${job.name}`);
        continue;
      }
      if (same) { console.log(`same     ${job.name}`); continue; }
      changed++;
      writeFileSync(join(left, `${job.name}-now.webp`), Buffer.from(packed, "base64"));
      if (shown) writeFileSync(join(left, `${job.name}-difference.webp`), Buffer.from(shown, "base64"));
      console.log(`CHANGED  ${job.name}: ${!old ? "there is no accepted picture" : size ?? `${count} dots, from ${where}`}`);
    } catch (error) {
      changed++;
      console.log(`FAIL     ${job.name}: ${String(error.message).slice(0, 400)}`);
    }
  }
}));
if (accept) writeFileSync(madeOn, `${process.platform}\n`);
console.log(changed ? `\n${changed} of ${jobs.length} are not as accepted. Look at them in ${left}` : `\nAll ${jobs.length} are as accepted.`);
await chrome.close();
await server.close();
process.exit(changed ? 1 : 0);
