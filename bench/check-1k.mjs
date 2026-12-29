// One command: node bench/check-1k.mjs
// Verifies SPEC budget: "`cordwain check --json`: Under a second for 1,000 files."
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { generateModule } from "./generate.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const load = () => execFileSync("uptime", { encoding: "utf8" }).trim();
const N = 1_000;
const dir = mkdtempSync(join(tmpdir(), "cordwain-check1k-"));

try {
  for (let i = 0; i < N; i++) writeFileSync(join(dir, `m${i}.tsx`), generateModule(i));

  const nativeBin = process.env.CORDWAIN_BIN ?? "/tmp/cordwain-target/release/cordwain";
  let nativeMs = null;
  let nativeLoad = null;
  if (existsSync(nativeBin)) {
    const before = load();
    const t0 = performance.now();
    const out = execFileSync(nativeBin, ["check", dir, "--json"], { encoding: "utf8" });
    nativeMs = +(performance.now() - t0).toFixed(1);
    nativeLoad = `${before} -> ${load()}`;
    const parsed = JSON.parse(out);
    if (!parsed.ok || parsed.files !== N) throw new Error(`Unexpected native check result: ${out}`);
  }

  const cliJs = here("../packages/cordwain/dist/cli.js");
  const beforeWasm = load();
  const t1 = performance.now();
  const wasmOut = execFileSync("node", [cliJs, "check", dir, "--json"], {
    encoding: "utf8",
    env: { ...process.env, CORDWAIN_NO_NATIVE: "1" },
  });
  const wasmMs = +(performance.now() - t1).toFixed(1);
  const wasmLoad = `${beforeWasm} -> ${load()}`;
  const wasmParsed = JSON.parse(wasmOut);
  if (!wasmParsed.ok || wasmParsed.files !== N) throw new Error(`Unexpected wasm check result: ${wasmOut}`);

  console.log(
    JSON.stringify(
      {
        command: "node bench/check-1k.mjs",
        files: N,
        linesPerFile: 200,
        nativeMs,
        nativeWithinBudget: nativeMs !== null ? nativeMs < 1000 : null,
        nativeUptime: nativeLoad,
        wasmMs,
        wasmWithinBudget: wasmMs < 1000,
        wasmUptime: wasmLoad,
        budgetMs: 1000,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
