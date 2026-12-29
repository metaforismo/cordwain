// Real Vite dev-server + Chrome HMR test:
// Verifies hot reload preserves React component state, updates imported constants, and deletes dropped CSS rules from the DOM.
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, loadConfigFromFile } from "vite";
import react from "@vitejs/plugin-react";
import { launch } from "./chrome.mjs";
import { colour } from "./tokens.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-hmr-")));
symlinkSync(here("../../node_modules"), join(dir, "node_modules"));

writeFileSync(join(dir, "index.html"), '<!doctype html><html><head><title>HMR</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
writeFileSync(join(dir, "tokens.ts"), 'export const PAD = 8;\n');
writeFileSync(join(dir, "App.tsx"), `import { useState } from "react";
import { style } from "cordwain";
import { PAD } from "./tokens";

export function App() {
  const [count, setCount] = useState(0);
  return (
    <div id="box" {...style({ p: PAD, bg: "accent" })}>
      <button id="inc" type="button" onClick={() => setCount((c) => c + 1)}>Count: {count}</button>
    </div>
  );
}
`);
writeFileSync(join(dir, "main.tsx"), `import { createRoot } from "react-dom/client";
import { App } from "./App";
createRoot(document.getElementById("root")!).render(<App />);
`);

const { config } = await loadConfigFromFile({ command: "serve", mode: "development" }, here("../../site/vite.config.ts"));
const [plugin] = config.plugins.flat().filter((p) => p?.name === "cordwain-style");

const server = await createServer({
  configFile: false,
  root: dir,
  logLevel: "error",
  resolve: config.resolve,
  plugins: [plugin, react()],
  server: { port: 0, fs: { strict: false } },
});
await server.listen();
const { port } = server.httpServer.address();
const chrome = await launch();

try {
  const page = await chrome.open(`http://localhost:${port}/`);
  await page.until(() => Boolean(document.getElementById("inc")));

  // 1. Increment React state 3 times.
  for (let i = 0; i < 3; i++) await page.run(() => document.getElementById("inc").click());
  await page.until(() => document.getElementById("inc")?.textContent === "Count: 3");

  const before = await page.run(() => ({
    bg: getComputedStyle(document.getElementById("box")).backgroundColor,
    pt: getComputedStyle(document.getElementById("box")).paddingTop,
    rules: [...document.querySelectorAll("style[data-ui]")].flatMap((s) => [...s.sheet.cssRules].map((r) => r.cssText)),
  }));
  assert.equal(before.bg, colour("accent", "light"));
  assert.equal(before.pt, "8px");
  assert.ok(before.rules.some((r) => r.includes("x-bg-accent")), "initial accent rule present");

  // 2. Edit App.tsx: change bg from "accent" to "danger".
  writeFileSync(join(dir, "App.tsx"), `import { useState } from "react";
import { style } from "cordwain";
import { PAD } from "./tokens";

export function App() {
  const [count, setCount] = useState(0);
  return (
    <div id="box" {...style({ p: PAD, bg: "danger" })}>
      <button id="inc" type="button" onClick={() => setCount((c) => c + 1)}>Count: {count}</button>
    </div>
  );
}
`);
  await page.until((red) => getComputedStyle(document.getElementById("box")).backgroundColor === red, colour("danger", "light"));
  const afterStyleEdit = await page.run(() => ({
    count: document.getElementById("inc").textContent,
    rules: [...document.querySelectorAll("style[data-ui]")].flatMap((s) => [...s.sheet.cssRules].map((r) => r.cssText)),
  }));
  assert.equal(afterStyleEdit.count, "Count: 3", "HMR kept React component state");
  assert.ok(afterStyleEdit.rules.some((r) => r.includes("x-bg-danger")), "new danger rule inserted");
  assert.ok(!afterStyleEdit.rules.some((r) => r.includes("x-bg-accent")), "old accent rule removed from DOM");

  // 3. Edit imported constant PAD in tokens.ts: 8 -> 20.
  writeFileSync(join(dir, "tokens.ts"), 'export const PAD = 20;\n');
  await page.until(() => getComputedStyle(document.getElementById("box")).paddingTop === "20px");
  const afterConstEdit = await page.run(() => ({
    count: document.getElementById("inc").textContent,
    rules: [...document.querySelectorAll("style[data-ui]")].flatMap((s) => [...s.sheet.cssRules].map((r) => r.cssText)),
  }));
  assert.equal(afterConstEdit.count, "Count: 3", "constant HMR kept React component state");
  assert.ok(!afterConstEdit.rules.some((r) => r.includes("x-pt-8")), "old padding rule removed from DOM");
  assert.ok(afterConstEdit.rules.some((r) => r.includes("x-pt-20")), "new padding rule present");
  assert.deepEqual(page.errors, []);

  console.log("ok    HMR keeps React state, updates imported constants, and removes dropped rules");
  await page.close();
} finally {
  await chrome.close();
  await server.close();
  rmSync(dir, { recursive: true, force: true });
}
