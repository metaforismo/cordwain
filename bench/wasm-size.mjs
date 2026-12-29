// One command: node bench/wasm-size.mjs
// Measures raw and gzip size of compiler.wasm against the SPEC budget (< 1.5 MB raw, < 500 KB gzip).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const data = readFileSync(here("../packages/cordwain/dist/compiler.wasm"));
const gz = gzipSync(data, { level: 9 });
const load = execFileSync("uptime", { encoding: "utf8" }).trim();

console.log(
  JSON.stringify(
    {
      command: "node bench/wasm-size.mjs",
      rawBytes: data.length,
      rawKb: +(data.length / 1024).toFixed(1),
      gzipBytes: gz.length,
      gzipKb: +(gz.length / 1024).toFixed(1),
      budgetRawKb: 1536,
      budgetGzipKb: 500,
      withinBudget: data.length < 1_572_864 && gz.length < 512_000,
      uptime: load,
    },
    null,
    2,
  ),
);
