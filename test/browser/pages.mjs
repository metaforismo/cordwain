// Takes pictures of pages of the site: node test/browser/pages.mjs out-folder "button,,start" [--width=1280] [--height=900] [--theme=dark] [--touch] [--rtl] [--whole] [--dpr=1] [--do=Pine,Harbour]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./chrome.mjs";

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [k, v = "1"] = a.slice(2).split("="); return [k, v]; }));
const [out, slugs = ""] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const base = flags.url ?? "http://localhost:5288/";
const [width, height, dpr] = [Number(flags.width ?? 1280), Number(flags.height ?? 900), Number(flags.dpr ?? 1)];
mkdirSync(out, { recursive: true });
const chrome = await launch();
let failed = 0;
async function shoot(slug) {
  const name = [slug || "front", flags.theme, flags.touch && "touch", flags.rtl && "rtl", flags.width].filter(Boolean).join("-");
  const page = await chrome.open(`${base}${slug ? `${slug}.html` : ""}`, { width, height, dpr, touch: Boolean(flags.touch), scheme: flags.theme === "dark" ? "dark" : "light" });
  try {
    // The first page after a start is compiled while we wait, which can take far longer than the three seconds of `until`.
    for (let i = 0; !(await page.run(() => Boolean(document.querySelector("h1")))); i++) {
      if (i > 150 || page.errors.some((e) => e.includes("Failed to fetch"))) throw new Error("The page did not come.");
      await page.sleep(200);
    }
    await page.run((theme, rtl) => { if (theme) document.documentElement.dataset.theme = theme; if (rtl) document.documentElement.dir = "rtl"; }, flags.theme, flags.rtl);
    await page.sleep(700);
    for (const what of (flags.do ?? "").split(",").filter(Boolean)) {
      await page.run((what) => [...document.querySelectorAll("button,a,[role=radio],label")].find((e) => e.textContent.trim().startsWith(what) || e.getAttribute("aria-label")?.startsWith(what))?.click(), what);
      await page.sleep(500);
    }
    const whole = flags.whole ? await page.run(() => document.documentElement.scrollHeight) : height;
    if (flags.whole) await page.cdp("Emulation.setDeviceMetricsOverride", { width, height: whole, deviceScaleFactor: dpr, mobile: Boolean(flags.touch) });
    await page.sleep(200);
    for (let y = 0, i = 1; y < whole; y += height, i++) {
      const { data } = await page.cdp("Page.captureScreenshot", { format: "png", clip: { x: 0, y, width, height: Math.min(height, whole - y), scale: 1 } });
      writeFileSync(join(out, `${name}-${i}.png`), Buffer.from(data, "base64"));
    }
    const wide = await page.run(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, `${Math.ceil(whole / height)} pictures`, wide > 0 ? `${wide} px too wide` : "", page.errors.length ? `reported: ${page.errors.join(" | ").slice(0, 700)}` : "ok");
  } catch (error) {
    failed++;
    console.log("FAIL", name, error.message.slice(0, 300), page.errors.join(" | ").slice(0, 700));
  }
  await page.close();
}
const queue = slugs.split(",");
await Promise.all(Array.from({ length: 2 }, async () => { for (let s = queue.shift(); s !== undefined; s = queue.shift()) await shoot(s); }));
await chrome.close();
process.exit(failed ? 1 : 0);
