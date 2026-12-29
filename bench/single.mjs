// One command: node bench/single.mjs
// Compile one 200-line TSX module again (warm median & min of 50 runs, WASM + native vs old TS compiler).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { defaultConfig } from "../packages/cordwain/dist/style.js";
import { generateModule } from "./generate.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const baseline = JSON.parse(readFileSync(here("baseline-old.json"), "utf8"));
const load = () => execFileSync("uptime", { encoding: "utf8" }).trim();

const sample = { name: "src/m42.tsx", code: generateModule(42) };
const wasmBytes = readFileSync(here("../packages/cordwain/dist/compiler.wasm"));
const inst = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {});
const ex = inst.exports;
const enc = new TextEncoder();
const dec = new TextDecoder();

const cfgBytes = enc.encode(JSON.stringify(defaultConfig));
const cfgPtr = ex.alloc(cfgBytes.length);
new Uint8Array(ex.memory.buffer, cfgPtr, cfgBytes.length).set(cfgBytes);
const configId = ex.set_config(cfgPtr, cfgBytes.length);
ex.dealloc(cfgPtr, cfgBytes.length);

const compileOne = () => {
  const metaBytes = enc.encode(
    JSON.stringify({ file: sample.name, configId, sources: ["cordwain", "cordwain/style"], emitCode: true, emitMap: true }),
  );
  const srcBytes = enc.encode(sample.code);
  const frameLen = 8 + metaBytes.length + srcBytes.length;
  const ptr = ex.alloc(frameLen);
  const mem = new Uint8Array(ex.memory.buffer, ptr, frameLen);
  const dv = new DataView(ex.memory.buffer, ptr, frameLen);
  dv.setUint32(0, metaBytes.length, true);
  mem.set(metaBytes, 4);
  dv.setUint32(4 + metaBytes.length, srcBytes.length, true);
  mem.set(srcBytes, 8 + metaBytes.length);
  const resPtr = ex.compile_module(ptr, frameLen);
  ex.dealloc(ptr, frameLen);
  const resLen = ex.result_len();
  const parsed = JSON.parse(dec.decode(new Uint8Array(ex.memory.buffer, resPtr, resLen)));
  ex.dealloc(resPtr, resLen);
  return parsed;
};

// Warm up JIT + wasm linear memory
let sampleAtoms = 0;
for (let i = 0; i < 10; i++) sampleAtoms = compileOne().atoms.length;
if (sampleAtoms < 90) throw new Error(`Expected >=90 unique atoms for sample module, got ${sampleAtoms}`);

const loadBefore = load();
const times = [];
for (let i = 0; i < 50; i++) {
  const t0 = performance.now();
  compileOne();
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
const loadAfter = load();

let nativeSingle = null;
const nativeBin = process.env.CORDWAIN_BIN ?? "/tmp/cordwain-target/release/cordwain";
if (existsSync(nativeBin)) {
  const dir = mkdtempSync(join(tmpdir(), "cordwain-single-"));
  try {
    writeFileSync(join(dir, "m42.tsx"), sample.code);
    const out = JSON.parse(execFileSync(nativeBin, ["bench-internal", dir], { encoding: "utf8" }).trim());
    nativeSingle = { medianMs: out.singleMedianMs, minMs: out.singleMinMs };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

console.log(
  JSON.stringify(
    {
      command: "node bench/single.mjs",
      lines: 200,
      wasmMedianMs: +times[25].toFixed(3),
      wasmMinMs: +times[0].toFixed(3),
      native: nativeSingle,
      oldTsCompilerMedianMs: baseline.singleMedianMs,
      oldTsCompilerMinMs: baseline.singleMinMs,
      uptimeBefore: loadBefore,
      uptimeAfter: loadAfter,
    },
    null,
    2,
  ),
);
