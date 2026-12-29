// CI size budget check: node bench/sizes.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const wasm = readFileSync(here("../packages/cordwain/dist/compiler.wasm"));
const wasmGz = gzipSync(wasm, { level: 9 });
const styleRt = readFileSync(here("../packages/cordwain/dist/style.js"));
const styleRtGz = gzipSync(styleRt, { level: 9 });

console.log(`wasm: ${(wasm.length / 1024).toFixed(1)} KB raw, ${(wasmGz.length / 1024).toFixed(1)} KB gzip`);
console.log(`runtime style.js: ${(styleRt.length / 1024).toFixed(1)} KB raw, ${(styleRtGz.length / 1024).toFixed(1)} KB gzip`);

assert.ok(wasm.length < 1_572_864, `wasm raw ${wasm.length} exceeds 1.5 MB budget`);
assert.ok(wasmGz.length < 512_000, `wasm gzip ${wasmGz.length} exceeds 500 KB budget`);
assert.ok(styleRtGz.length < 9_216, `runtime style.js gzip ${styleRtGz.length} exceeds 9 KB budget`);
console.log("ok    all size budgets within SPEC limits");
