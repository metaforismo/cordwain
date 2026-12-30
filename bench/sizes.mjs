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

// Bundle the published entry so the platform adapter and all reachable runtime code count.
const { build } = await import("esbuild");
async function measure(name) {
  const entry = name === "all" ? "*" : "{ " + name + " }";
  const phone = await build({
    stdin: { contents: `export ${entry} from "cordwain";`, resolveDir: here("../") },
    conditions: ["react-native"],
    tsconfigRaw: { compilerOptions: {} },
    define: { __DEV__: "false" },
    bundle: true,
    format: "esm",
    minify: true,
    external: ["react", "react-native", "react-native-safe-area-context"],
    write: false,
  });
  const file = phone.outputFiles[0];
  const gzip = gzipSync(file.contents, { level: 9 }).length;
  console.log(`phone ${name}: ${file.contents.length} bytes raw, ${gzip} bytes gzip`);
  return { gzip, text: file.text };
}

const button = await measure("Button");
const controls = { Slider: "minHeight:160", Switch: "height:31,width:51", Toolbar: "borderRadius:15," };
for (const [name, marker] of Object.entries(controls)) {
  const control = await measure(name);
  assert.ok(control.text.includes(marker), `Update the ${name} table marker`);
  assert.ok(!button.text.includes(marker), `Button includes the ${name} table`);
}
await measure("Form");
assert.ok((await measure("Dialog")).gzip <= 21853, "phone Dialog exceeds 21853 bytes gzip");
assert.ok((await measure("Menu")).gzip <= 19561, "phone Menu exceeds 19561 bytes gzip");
assert.ok((await measure("Select")).gzip <= 31346, "phone Select exceeds 31346 bytes gzip");
assert.ok((await measure("Toaster")).gzip <= 18998, "phone Toaster exceeds 18998 bytes gzip");
const all = await measure("all");
assert.ok(all.gzip <= 72000, "phone kit exceeds 72000 bytes gzip");
assert.ok(!all.text.includes("has no field on the screen"), "development warning shipped");
assert.ok(button.gzip <= 11450, "phone Button exceeds 11450 bytes gzip");
