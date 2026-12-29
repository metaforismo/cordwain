// What one part of the kit costs an app that uses only that part: node bench/components.mjs [--all]
// The kit is compiled once, as it is for publishing. Then every part is bundled alone, without React, and weighed.
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { transform } from "esbuild";
import { build, loadConfigFromFile } from "vite";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const src = here("../packages/cordwain/src");
const out = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-weigh-")));
/** From SPEC.md: under 5 KB for the two that nearly every screen has. */
const LIMITS = { Button: 5120, List: 5120 };
/** Files that others share, and that are no part of their own. */
const SHARED = new Set(["look", "icons", "field-context"]);
/** A part that shows another one brings it along. Whatever is not here must not come. */
const SHOWS = JSON.parse(readFileSync(here("components.json"), "utf8"));

const { config } = await loadConfigFromFile({ command: "build", mode: "production" }, here("../packages/cordwain/vite.config.ts"));
const external = [/^react/, "vite", "typescript", "esbuild", "rollup", /^node:/];
const plugins = config.plugins.flat().filter((p) => p?.name !== "cordwain-assets");
await build({ configFile: false, logLevel: "warn", plugins, build: { outDir: join(out, "kit"), emptyOutDir: true, minify: false, target: "es2022", lib: { formats: ["es"], entry: { index: join(src, "index.ts") } }, rollupOptions: { external, output: { preserveModules: true, preserveModulesRoot: src, entryFileNames: "[name].js" } } } });
const css = readdirSync(join(out, "kit"), { recursive: true }).filter((f) => String(f).endsWith(".css"));

const text = readFileSync(join(src, "components/index.ts"), "utf8");
const homes = new Map([...text.matchAll(/^export \{([^}]*)\} from "\.\/([a-z-]+)"/gm)].flatMap(([, list, file]) => list.split(",").map((n) => n.trim()).filter((n) => /^[A-Z]\w+$/.test(n) && !n.endsWith("Icon")).map((n) => [n, file])));
const names = [...homes.keys()];
const sizes = new Map();
const weigh = async (name) => {
  const id = "\0one";
  const [{ output }] = [await build({
    configFile: false, logLevel: "error",
    plugins: [{ name: "one", resolveId: (s) => (s === "one" ? id : null), load: (s) => (s === id ? `export { ${name} } from ${JSON.stringify(join(out, "kit/index.js"))};` : null) }],
    build: { write: false, minify: false, target: "es2022", modulePreload: false, rollupOptions: { input: "one", preserveEntrySignatures: "strict", external, treeshake: { moduleSideEffects: (f) => f === id } } },
  })].flat();
  const chunk = output.find((o) => o.type === "chunk");
  // Vite does not shorten the spaces of a library, and an app would.
  const { code } = await transform(chunk.code, { minify: true, format: "esm", target: "es2022" });
  const parts = Object.entries(chunk.modules).filter(([, m]) => m.renderedLength > 0).map(([f, m]) => (sizes.set(`${name} ${basename(f, ".js")}`, m.renderedLength), relative(join(out, "kit"), f))).filter((f) => f.startsWith("components/")).map((f) => basename(f, ".js")).filter((f) => !SHARED.has(f));
  return { name, gzip: gzipSync(code, { level: 9 }).length, parts };
};

const fail = [];
const weighed = [];
for (let i = 0; i < names.length; i += 4) weighed.push(...(await Promise.all(names.slice(i, i + 4).map(weigh))));
const own = (name) => homes.get(name);
for (const { name, gzip, parts } of weighed) {
  if (LIMITS[name] && gzip >= LIMITS[name]) fail.push(`${name} is ${gzip} bytes, and ${LIMITS[name]} is the most.`);
  if (!parts.includes(own(name))) fail.push(`${name} was weighed, but its own file ${own(name)} was not seen in it. This check is broken.`);
  const allowed = new Set([own(name), ...(SHOWS[name] ?? [])]);
  const extra = parts.filter((p) => !allowed.has(p));
  if (extra.length) fail.push(`${name} brings ${extra.join(", ")}, which it does not show.`);
  const gone = (SHOWS[name] ?? []).filter((p) => !parts.includes(p));
  if (gone.length) fail.push(`${name} no longer brings ${gone.join(", ")}. Take it out of components.json.`);
}
if (css.length !== 1) fail.push(`The kit makes ${css.length} files of CSS: ${css.join(", ") || "none"}.`);
const kB = (n) => `${(n / 1024).toFixed(2)} KB`;
const shown = process.argv.includes("--all") ? weighed.toSorted((a, b) => b.gzip - a.gzip) : weighed.filter((w) => LIMITS[w.name]);
for (const { name, gzip, parts } of shown) console.log(`${name.padEnd(20)} ${kB(gzip).padStart(9)} gzip${process.argv.includes("--all") ? `  ${parts.filter((p) => p !== own(name)).join(" ")}` : ""}`);
if (css.length === 1) { const all = readFileSync(join(out, "kit", String(css[0]))); console.log(`${"CSS of all parts".padEnd(20)} ${kB(gzipSync(all, { level: 9 }).length).padStart(9)} gzip, ${kB(all.length)} raw, one file`); }
rmSync(out, { recursive: true, force: true });
if (fail.length) { console.error(`\n${fail.join("\n")}`); process.exit(1); }
console.log(`ok    ${weighed.length} parts weighed, none brings another that it does not show`);
