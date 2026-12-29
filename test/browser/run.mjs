// Runs every test in the installed Chrome: node test/browser/run.mjs [part of a name] [--built | --both]
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { launch } from "./chrome.mjs";
import { startServer } from "./server.mjs";
import * as behaviour from "./behaviour.mjs";
import * as data from "./data.mjs";
import * as dates from "./dates.mjs";
import * as forms from "./forms.mjs";
import * as motion from "./motion.mjs";
import * as navigation from "./navigation.mjs";
import * as rest from "./rest.mjs";
import * as styles from "./styles.mjs";

const wanted = (process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "").toLowerCase().split("|");
const servers = await Promise.all(["dev", "built", "runtime"].map((kind) => startServer(kind, { createServer, react })));
const urls = Object.fromEntries(servers.map((s) => [s.kind, s.url]));
const chrome = await launch();
const tests = [...Object.values(behaviour), ...Object.values(data), ...Object.values(dates), ...Object.values(forms), ...Object.values(motion), ...Object.values(navigation), ...Object.values(rest), ...Object.values(styles)].flat().filter((t) => wanted.some((w) => t.name.toLowerCase().includes(w)));
// Both ways in one go share the servers and the browser, which take longer to start than most tests to run.
const kinds = process.argv.includes("--both") ? ["dev", "built"] : [process.argv.includes("--built") ? "built" : "dev"];
let failed = 0;
const queue = kinds.flatMap((kind) => tests.map((test) => ({ ...test, kind })));
const total = queue.length;

async function worker() {
  for (let test = queue.shift(); test; test = queue.shift()) {
    const pages = [];
    const open = async (fixture, options = {}) => {
      const page = await chrome.open(`${urls[options.kind ?? test.kind]}?f=${fixture}${options.rtl ? "&rtl" : ""}`, options);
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
      console.log(`ok    ${test.kind} ${test.name} (${Math.round(performance.now() - began)} ms)`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${test.kind} ${test.name}\n      ${String(error.stack ?? error).split("\n").slice(0, 6).join("\n      ")}`);
    }
    await Promise.all(pages.map((p) => p.close().catch(() => undefined)));
  }
}
await Promise.all(Array.from({ length: 7 }, worker));
console.log(`\n${total - failed} of ${total} passed`);
await chrome.close();
await Promise.all(servers.map((s) => s.close()));
process.exit(failed ? 1 : 0);
