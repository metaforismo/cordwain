// One command: node bench/app-size.mjs
// Measures output JS and CSS size (raw & gzip) of the starting app from README, with and without plugin,
// compared against the old TypeScript compiler baseline.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const repoRoot = here("..");
const pkgRoot = join(repoRoot, "packages/cordwain");
const baseline = JSON.parse(readFileSync(here("baseline-old.json"), "utf8"));
const load = () => execFileSync("uptime", { encoding: "utf8" }).trim();

const app = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-appsize-")));
const modules = join(app, "node_modules");
try {
  mkdirSync(join(modules, "cordwain"), { recursive: true });
  cpSync(join(pkgRoot, "dist"), join(modules, "cordwain/dist"), { recursive: true });
  cpSync(join(pkgRoot, "package.json"), join(modules, "cordwain/package.json"));
  const { resolve } = createRequire(join(repoRoot, "package.json"));
  const place = (name) => resolve(`${name}/package.json`).replace(/\/package\.json$/, "");
  for (const name of ["react", "react-dom", "vite"]) symlinkSync(place(name), join(modules, name));

  const start = [...readFileSync(join(pkgRoot, "README.md"), "utf8").matchAll(/```(\w+) (\S+)\n([\s\S]*?)```/g)].map(([, , file, text]) => [file, text]);
  for (const [file, text] of start) writeFileSync(join(app, file), text);
  writeFileSync(join(app, "index.html"), '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script type="module" src="./main.tsx"></script></body></html>');

  const { build } = await import(pathToFileURL(join(modules, "vite/dist/node/index.js")).href);
  const { default: cordwain } = await import(pathToFileURL(join(modules, "cordwain/dist/vite.js")).href);

  const measure = async (plugins) => {
    await build({ root: app, configFile: false, logLevel: "silent", plugins, esbuild: { jsx: "automatic" }, build: { outDir: "out", emptyOutDir: true } });
    const files = readdirSync(join(app, "out/assets")).map((f) => [f, readFileSync(join(app, "out/assets", f))]);
    const jsBuf = Buffer.concat(files.filter(([f]) => f.endsWith(".js")).map(([, d]) => d));
    const cssBuf = Buffer.concat(files.filter(([f]) => f.endsWith(".css")).map(([, d]) => d));
    return {
      jsRawKb: +(jsBuf.length / 1024).toFixed(1),
      jsGzipKb: +(gzipSync(jsBuf).length / 1024).toFixed(1),
      cssRawKb: +(cssBuf.length / 1024).toFixed(1),
      cssGzipKb: +(gzipSync(cssBuf).length / 1024).toFixed(1),
    };
  };

  const loadBefore = load();
  const withPlugin = await measure([cordwain()]);
  const withoutPlugin = await measure([]);
  const loadAfter = load();

  console.log(
    JSON.stringify(
      {
        command: "node bench/app-size.mjs",
        withPlugin,
        withoutPlugin,
        oldTsCompilerWithPlugin: baseline.startingAppWithPlugin,
        oldTsCompilerWithoutPlugin: baseline.startingAppWithoutPlugin,
        uptimeBefore: loadBefore,
        uptimeAfter: loadAfter,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(app, { recursive: true, force: true });
}
