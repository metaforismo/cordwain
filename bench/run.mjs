// The numbers in the README: node bench/run.mjs. Builds each page as for production, then measures one page at a time in the
// installed Chrome. Every time is the median of many runs, with the fastest beside it.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build, loadConfigFromFile, preview } from "vite";
import react from "@vitejs/plugin-react";
import { launch } from "../test/browser/chrome.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = mkdtempSync(join(tmpdir(), "cordwain-bench-"));
const pages = ["empty", "plain", "kit", "all"];
const kb = (n) => (n / 1024).toFixed(1).padStart(6);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const row = (name, ...cells) => console.log(`${name.padEnd(34)}${cells.join("  ")}`);

const servers = await Promise.all(pages.map(async (name) => {
  const { config } = await loadConfigFromFile({ command: "build", mode: "production" }, here("../site/vite.config.ts"));
  const styles = config.plugins.flat().find((p) => p?.name === "cordwain-style");
  const alias = [{ find: "/entry", replacement: here(`pages/${name}.tsx`) }, ...config.resolve.alias];
  const base = { configFile: false, root: here("pages"), logLevel: "error", resolve: { ...config.resolve, alias }, plugins: [styles, react()], build: { outDir: join(out, name), emptyOutDir: true, chunkSizeWarningLimit: 9999 } };
  await build(base);
  const server = await preview({ ...base, preview: { port: 0 } });
  const files = readdirSync(join(out, name, "assets")).map((f) => [f, readFileSync(join(out, name, "assets", f))]);
  const size = (end) => files.filter(([f]) => f.endsWith(end)).reduce(([a, b], [, data]) => [a + data.length, b + gzipSync(data).length], [0, 0]);
  return { name, url: server.resolvedUrls?.local?.[0] ?? `http://localhost:${server.httpServer.address().port}/`, js: size(".js"), css: size(".css"), close: () => server.close() };
}));
const at = Object.fromEntries(servers.map((s) => [s.name, s]));

console.log(`${cpus()[0].model}, ${process.platform}. Sizes in KB: as is, and gzip. JavaScript without React and the page itself.\n`);
row("Size", "    JS   gzip      CSS   gzip");
for (const [name, label] of [["plain", "Button and row by hand"], ["kit", "Button and List of Cordwain"], ["all", "Every control of Cordwain"]]) {
  const s = at[name];
  row(label, kb(s.js[0] - at.empty.js[0]), kb(s.js[1] - at.empty.js[1]), "", kb(s.css[0]), kb(s.css[1]));
}

const chrome = await launch();
const cases = [["plain", "buttons", "One class, by hand"], ["kit", "styled", "Cordwain: style() on a button"], ["kit", "buttons", "Cordwain: <Button>"]];
const open = async (name) => {
  const page = await chrome.open(at[name].url, { width: 1000, height: 800 });
  await page.until(() => typeof window.show === "function");
  await page.cdp("Performance.enable");
  return page;
};
const metrics = async (page) => Object.fromEntries((await page.cdp("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

console.log("\n1,000 buttons, in ms                mount   fastest   theme   fastest   renders by the theme");
for (const [name, view, label] of cases) {
  const page = await open(name);
  const result = await page.run(async (view) => {
    const mounts = [], themes = [];
    const rest = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    for (let i = 0; i < 25; i++) {
      window.show("");
      await rest();
      const began = performance.now();
      window.show(view);
      void document.body.offsetHeight;
      if (i >= 5) mounts.push(performance.now() - began);
      await rest();
    }
    const before = window.renders();
    for (let i = 0; i < 25; i++) {
      const began = performance.now();
      document.documentElement.dataset.theme = i % 2 ? "light" : "dark";
      void document.body.offsetHeight;
      void getComputedStyle(document.querySelector("#root").lastElementChild).color;
      if (i >= 5) themes.push(performance.now() - began);
      await rest();
    }
    return { mounts, themes, renders: window.renders() - before };
  }, view);
  const f = (n) => n.toFixed(1).padStart(6);
  row(label, f(median(result.mounts)), "", f(Math.min(...result.mounts)), "", f(median(result.themes)), "", f(Math.min(...result.themes)), "", String(result.renders).padStart(6));
  await page.close();
}

console.log("\nPointer through a list of 1,000 rows   ms of style work for each move   elements in the list");
for (const [name, label] of [["plain", "One class, by hand"], ["kit", "Cordwain: <List>"]]) {
  const page = await open(name);
  await page.run(() => window.show("list"));
  const rounds = [];
  for (let round = 0; round < 6; round++) {
    const before = await metrics(page);
    const moves = 40;
    for (let i = 0; i < moves; i++) {
      await page.move(120, 24 + ((i * 7) % 19) * 28);
      await page.run(() => new Promise(requestAnimationFrame));
    }
    const after = await metrics(page);
    if (round > 0) rounds.push(((after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000) / moves);
  }
  const count = await page.run(() => document.querySelectorAll("#root *").length);
  row(label, `     ${median(rounds).toFixed(3)}`, `                       ${count}`);
  await page.close();
}
await chrome.close();
await Promise.all(servers.map((s) => s.close()));
rmSync(out, { recursive: true, force: true });
process.exit(0);
