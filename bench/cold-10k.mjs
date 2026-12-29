// One command: node bench/cold-10k.mjs
// Cold compile of 10,000 generated 200-line TSX modules (WASM 1-thread + WASM parallel + native 1-thread + native parallel vs old TS compiler baseline).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { defaultConfig } from "../packages/cordwain/dist/style.js";
import { generateModule } from "./generate.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const N = 10_000;

function runWasmRange(wasmMod, cfgJson, start, end) {
  const inst = new WebAssembly.Instance(wasmMod, {});
  const ex = inst.exports;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const cfgBytes = enc.encode(cfgJson);
  const cfgPtr = ex.alloc(cfgBytes.length);
  new Uint8Array(ex.memory.buffer, cfgPtr, cfgBytes.length).set(cfgBytes);
  const configId = ex.set_config(cfgPtr, cfgBytes.length);
  ex.dealloc(cfgPtr, cfgBytes.length);

  let totalAtoms = 0;
  for (let i = start; i < end; i++) {
    const code = generateModule(i);
    const metaBytes = enc.encode(
      JSON.stringify({
        file: `src/m${i}.tsx`,
        configId,
        sources: ["cordwain", "cordwain/style"],
        emitCode: true,
        emitMap: true,
      }),
    );
    const srcBytes = enc.encode(code);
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
    if (parsed.problems?.length) throw new Error(parsed.problems[0].message);
    totalAtoms += parsed.atoms.length;
  }
  return totalAtoms;
}

if (!isMainThread) {
  const { wasmMod, cfgJson, start, end } = workerData;
  parentPort.postMessage(runWasmRange(wasmMod, cfgJson, start, end));
  process.exit(0);
}

const baseline = JSON.parse(readFileSync(here("baseline-old.json"), "utf8"));
const load = () => execFileSync("uptime", { encoding: "utf8" }).trim();

const modules = Array.from({ length: N }, (_, i) => ({ name: `src/m${i}.tsx`, code: generateModule(i) }));
const wasmBytes = readFileSync(here("../packages/cordwain/dist/compiler.wasm"));
const mod = new WebAssembly.Module(wasmBytes);
const cfgJson = JSON.stringify(defaultConfig);

// 1. Single-threaded WASM cold compile (pre-generated sources in memory, matching native & old TS).
const inst = new WebAssembly.Instance(mod, {});
const ex = inst.exports;
const enc = new TextEncoder();
const dec = new TextDecoder();
const cfgBytes = enc.encode(cfgJson);
const cfgPtr = ex.alloc(cfgBytes.length);
new Uint8Array(ex.memory.buffer, cfgPtr, cfgBytes.length).set(cfgBytes);
const configId = ex.set_config(cfgPtr, cfgBytes.length);
ex.dealloc(cfgPtr, cfgBytes.length);

const loadBeforeWasm = load();
const t0 = performance.now();
let totalAtoms = 0;
for (let i = 0; i < N; i++) {
  const m = modules[i];
  const metaBytes = enc.encode(
    JSON.stringify({
      file: m.name,
      configId,
      sources: ["cordwain", "cordwain/style"],
      emitCode: true,
      emitMap: true,
    }),
  );
  const srcBytes = enc.encode(m.code);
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
  if (parsed.problems?.length) throw new Error(parsed.problems[0].message);
  totalAtoms += parsed.atoms.length;
}
const wasmMs = performance.now() - t0;
const loadAfterWasm = load();
if (totalAtoms < 900_000) throw new Error(`Expected >=900k unique module atoms across 10k modules, got ${totalAtoms}`);

// 2. Parallel WASM cold compile across worker threads.
const workers = Math.min(availableParallelism(), 8);
const chunk = Math.ceil(N / workers);
const loadBeforeWasmPar = load();
const tp0 = performance.now();
const parCounts = await Promise.all(
  Array.from({ length: workers }, (_, w) => {
    const start = w * chunk;
    const end = Math.min(N, start + chunk);
    if (start >= end) return Promise.resolve(0);
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { wasmMod: mod, cfgJson, start, end },
      });
      worker.once("message", resolve);
      worker.once("error", reject);
    });
  }),
);
const wasmParallelMs = performance.now() - tp0;
const loadAfterWasmPar = load();
const wasmParallelAtoms = parCounts.reduce((a, b) => a + b, 0);
if (wasmParallelAtoms !== totalAtoms) {
  throw new Error(`Parallel WASM atoms mismatch: ${wasmParallelAtoms} vs ${totalAtoms}`);
}

// 3. Native Rust binary cold compile (single-threaded + parallel).
let nativeResult = null;
const nativeBin = process.env.CORDWAIN_BIN ?? "/tmp/cordwain-target/release/cordwain";
if (existsSync(nativeBin)) {
  const dir = mkdtempSync(join(tmpdir(), "cordwain-10k-"));
  try {
    for (let i = 0; i < N; i++) writeFileSync(join(dir, `m${i}.tsx`), modules[i].code);
    const loadBeforeNative = load();
    const out = execFileSync(nativeBin, ["bench-internal", dir], { encoding: "utf8" }).trim();
    const loadAfterNative = load();
    nativeResult = { ...JSON.parse(out), loadBefore: loadBeforeNative, loadAfter: loadAfterNative };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

console.log(
  JSON.stringify(
    {
      command: "node bench/cold-10k.mjs",
      modules: N,
      linesPerModule: 200,
      totalUniqueModuleAtoms: totalAtoms,
      wasmSingleThreadMs: +wasmMs.toFixed(1),
      wasmSingleSpeedupVsOld: +(baseline.cold10000Ms / wasmMs).toFixed(2),
      wasmUptimeBefore: loadBeforeWasm,
      wasmUptimeAfter: loadAfterWasm,
      wasmParallelMs: +wasmParallelMs.toFixed(1),
      wasmWorkers: workers,
      wasmParallelSpeedupVsOld: +(baseline.cold10000Ms / wasmParallelMs).toFixed(2),
      wasmParallelUptimeBefore: loadBeforeWasmPar,
      wasmParallelUptimeAfter: loadAfterWasmPar,
      native: nativeResult
        ? {
            coldSingleThreadMs: nativeResult.coldMs,
            coldParallelMs: nativeResult.coldParallelMs,
            threads: nativeResult.threads,
            totalUniqueModuleAtoms: nativeResult.totalAtoms,
            speedupSingleVsOld: +(baseline.cold10000Ms / nativeResult.coldMs).toFixed(2),
            speedupParallelVsOld: +(baseline.cold10000Ms / nativeResult.coldParallelMs).toFixed(2),
            uptimeBefore: nativeResult.loadBefore,
            uptimeAfter: nativeResult.loadAfter,
          }
        : null,
      oldTsCompilerColdMs: baseline.cold10000Ms,
      oldTsCompilerLoad: baseline.uptimeLoad,
    },
    null,
    2,
  ),
);
