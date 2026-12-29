// The built package as a stranger gets it: copied into the node_modules of a new app, with the plugin and without.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const pkgRoot = join(repoRoot, "packages/cordwain");
const app = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-app-")));
const modules = join(app, "node_modules");
try {
  mkdirSync(join(modules, "cordwain"), { recursive: true });
  cpSync(join(pkgRoot, "dist"), join(modules, "cordwain/dist"), { recursive: true });
  cpSync(join(pkgRoot, "package.json"), join(modules, "cordwain/package.json"));
  const { resolve } = createRequire(join(repoRoot, "package.json"));
  const place = (name) => resolve(`${name}/package.json`).replace(/\/package\.json$/, "");
  mkdirSync(join(modules, "@types"));
  for (const name of ["react", "react-dom", "vite", "typescript", "@types/react", "@types/react-dom"]) symlinkSync(place(name), join(modules, name));

  // The start from the README, word for word.
  const start = [...readFileSync(join(pkgRoot, "README.md"), "utf8").matchAll(/```(\w+) (\S+)\n([\s\S]*?)```/g)].map(([, , file, text]) => [file, text]);
  assert.deepEqual(start.map(([f]) => f), ["vite.config.ts", "main.tsx"], "the README has a start with these two files");
  for (const [file, text] of start) writeFileSync(join(app, file), text);
  writeFileSync(join(app, "index.html"), '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script type="module" src="./main.tsx"></script></body></html>');
  writeFileSync(join(app, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, jsx: "react-jsx", module: "esnext", moduleResolution: "bundler", target: "es2022", lib: ["es2023", "dom", "dom.iterable"], noEmit: true, types: [] }, include: ["main.tsx"] }));
  execFileSync(process.execPath, [join(place("typescript"), "bin/tsc"), "-p", app], { stdio: "inherit" });

  const { build } = await import(pathToFileURL(join(modules, "vite/dist/node/index.js")).href);
  const { default: cordwain } = await import(pathToFileURL(join(modules, "cordwain/dist/vite.js")).href);
  for (const [name, plugins] of [["with the plugin", [cordwain()]], ["without it", []]]) {
    await build({ root: app, configFile: false, logLevel: "warn", plugins, esbuild: { jsx: "automatic" }, build: { outDir: "out", emptyOutDir: true } });
    const files = readdirSync(join(app, "out/assets")).map((f) => [f, readFileSync(join(app, "out/assets", f), "utf8")]);
    const js = files.filter(([f]) => f.endsWith(".js")).map(([, t]) => t).join("");
    const css = files.filter(([f]) => f.endsWith(".css")).map(([, t]) => t).join("");
    const ships = js.includes("There is no condition");
    assert.equal(ships, name === "without it", `${name}: the compiler ${ships ? "ships" : "does not ship"} with the app`);
    if (!ships) assert.match(css, /\.x-px-|\.x-ps-/);
    console.log(`ok    package, ${name}: ${(gzipSync(js).length / 1024).toFixed(1)} KB of JavaScript with React, ${(gzipSync(css).length / 1024).toFixed(1)} KB of CSS (gzip)`);
  }
} finally {
  rmSync(app, { recursive: true, force: true });
}
