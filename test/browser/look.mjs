// Takes pictures of the sheets in site/sheets, for a person to look at:
// node test/browser/look.mjs out-folder core [light,dark] [--width=1080] [--rtl] [--touch] [--forced] [--do=menu] [--css=theme.css]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./chrome.mjs";

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [k, v = "1"] = a.slice(2).split("="); return [k, v]; }));
const [out, sheets, themes = "light,dark"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const base = flags.url ?? "http://localhost:5288/sheets/";
mkdirSync(out, { recursive: true });
const chrome = await launch();

/** Real states, not classes that look like them: the browser itself is told that an element is hovered or pressed. */
async function force(page) {
  await page.cdp("DOM.enable");
  await page.cdp("CSS.enable");
  const { root } = await page.cdp("DOM.getDocument", { depth: 0 });
  for (const state of ["hover", "active", "focus-visible"]) {
    const { nodeIds } = await page.cdp("DOM.querySelectorAll", { nodeId: root.nodeId, selector: `[data-force="${state}"] :is(button,input,a,article,textarea${state === "focus-visible" ? "" : ",label"})` });
    for (const nodeId of nodeIds) await page.cdp("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: state === "active" ? ["active", "hover"] : [state] });
  }
}
const jobs = sheets.split(",").flatMap((sheet) => themes.split(",").flatMap((theme) => ["", ...(flags.do ?? "").split(",").filter(Boolean)].map((press) => ({ sheet, theme, press }))));
async function picture({ sheet, theme, press }) {
  const width = Number(flags.width ?? 1160);
  const step = Number(flags.height ?? 900);
  const name = [sheet, theme, flags.rtl && "rtl", flags.touch && "touch", flags.forced && "forced", press].filter(Boolean).join("-");
  const page = await chrome.open(`${base}?s=${sheet}&theme=${theme}${flags.rtl ? "&rtl" : ""}`, { width, height: step, dpr: Number(flags.dpr ?? 2), touch: Boolean(flags.touch) });
  await page.until(() => document.querySelector("#root")?.childElementCount > 0).catch((e) => { throw new Error(`${name} drew nothing: ${page.errors.join(" | ").slice(0, 1500) || e.message}`); });
  if (flags.forced) await page.cdp("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }, { name: "prefers-color-scheme", value: theme === "dark" ? "dark" : "light" }] });
  // A theme that is not in the site, as `cordwain theme --format css` writes it.
  if (flags.css) await page.run((css) => { document.head.append(Object.assign(document.createElement("style"), { textContent: css })); }, readFileSync(flags.css, "utf8"));
  await force(page);
  if (press) {
    // An id, the start of a name or of the text. With "over " before it the pointer only rests there.
    const over = press.startsWith("over ");
    const found = await page.run((what) => {
      const el = [...document.querySelectorAll("button,a,input,[role=treeitem],[role=option],[role=gridcell]")].find((e) => e.id === what || e.getAttribute("aria-label")?.startsWith(what) || e.textContent.startsWith(what));
      el?.setAttribute("data-look", "");
      return Boolean(el);
    }, over ? press.slice(5) : press);
    if (!found) throw new Error(`${name}: there is nothing called that`);
    await (over ? page.hover("css:[data-look]") : page.click("css:[data-look]"));
    await page.sleep(over ? 900 : 500);
    await page.shot(join(out, `${name}.png`));
  } else {
    await page.sleep(300);
    const height = await page.run(() => document.documentElement.scrollHeight);
    // A picture beyond the window forgets the forced colours, so the window grows instead.
    if (flags.forced) await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: Number(flags.dpr ?? 2), mobile: false });
    for (let y = 0, i = 1; y < height; y += step, i++) {
      const { data } = await page.cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: !flags.forced, clip: { x: 0, y, width, height: Math.min(step, height - y), scale: 1 } });
      writeFileSync(join(out, `${name}-${i}.png`), Buffer.from(data, "base64"));
    }
  }
  console.log(name, page.errors.length ? `reported: ${page.errors.join(" | ").slice(0, 800)}` : "ok");
  await page.close();
}
const results = await Promise.allSettled(jobs.map(picture));
await chrome.close();
for (const r of results) if (r.status === "rejected") console.log("FAIL", r.reason.message);
process.exit(results.some((r) => r.status === "rejected") ? 1 : 0);
