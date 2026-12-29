// Runs every test in the installed Chrome: node test/browser/run.mjs [part of a name] [--built]
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { launch } from "./chrome.mjs";
import { startServer } from "./server.mjs";
import * as behaviour from "./behaviour.mjs";
import * as forms from "./forms.mjs";
import * as styles from "./styles.mjs";

const wanted = (process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "").toLowerCase().split("|");
const servers = await Promise.all(["dev", "built", "runtime"].map((kind) => startServer(kind, { createServer, react })));
const urls = Object.fromEntries(servers.map((s) => [s.kind, s.url]));
const chrome = await launch();
const tests = [...Object.values(behaviour), ...Object.values(forms), ...Object.values(styles)].flat().filter((t) => wanted.some((w) => t.name.toLowerCase().includes(w)));
const kind = process.argv.includes("--built") ? "built" : "dev";
let failed = 0;
const queue = [...tests];

async function worker() {
  for (let test = queue.shift(); test; test = queue.shift()) {
    const pages = [];
    const open = async (fixture, options = {}) => {
      const page = await chrome.open(`${urls[options.kind ?? kind]}?f=${fixture}${options.rtl ? "&rtl" : ""}`, options);
      pages.push(page);
      await page.until(() => document.querySelector("#root")?.childElementCount > 0);
      return page;
    };
    const began = performance.now();
    try {
      let timer;
      await Promise.race([test.run(open), new Promise((_, fail) => { timer = setTimeout(() => fail(new Error("Took longer than 20 seconds")), 20_000); })]).finally(() => clearTimeout(timer));
      const errors = pages.flatMap((p) => p.errors);
      if (errors.length) throw new Error(`The page reported: ${errors.join(" | ").slice(0, 600)}`);
      console.log(`ok    ${test.name} (${Math.round(performance.now() - began)} ms)`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${test.name}\n      ${String(error.stack ?? error).split("\n").slice(0, 6).join("\n      ")}`);
    }
    await Promise.all(pages.map((p) => p.close().catch(() => undefined)));
  }
}
await Promise.all(Array.from({ length: 7 }, worker));
console.log(`\n${tests.length - failed} of ${tests.length} passed`);
await chrome.close();
await Promise.all(servers.map((s) => s.close()));
process.exit(failed ? 1 : 0);
