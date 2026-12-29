// One command: node bench/static-only.mjs
// Verifies SPEC budget: "Run time for only static styles, web: 0 bytes".
// Builds an identical React app with static style() calls (via Vite plugin) vs hand-written className,
// asserting 0 bytes of Cordwain JS runtime ship in the bundle.
import assert from "node:assert/strict";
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
const load = () => execFileSync("uptime", { encoding: "utf8" }).trim();

const app = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-static-")));
const modules = join(app, "node_modules");
try {
  mkdirSync(join(modules, "cordwain"), { recursive: true });
  cpSync(join(pkgRoot, "dist"), join(modules, "cordwain/dist"), { recursive: true });
  cpSync(join(pkgRoot, "package.json"), join(modules, "cordwain/package.json"));
  const { resolve } = createRequire(join(repoRoot, "package.json"));
  const place = (name) => resolve(`${name}/package.json`).replace(/\/package\.json$/, "");
  for (const name of ["react", "react-dom", "vite"]) symlinkSync(place(name), join(modules, name));

  writeFileSync(
    join(app, "index.html"),
    '<!doctype html><html><head><title>Static</title></head><body><div id="root"></div><script type="module" src="./main.tsx"></script></body></html>',
  );
  const { build } = await import(pathToFileURL(join(modules, "vite/dist/node/index.js")).href);
  const { default: cordwain } = await import(pathToFileURL(join(modules, "cordwain/dist/vite.js")).href);

  const runBuild = async (entrySource, plugins) => {
    writeFileSync(join(app, "main.tsx"), entrySource);
    await build({
      root: app,
      configFile: false,
      logLevel: "silent",
      plugins,
      esbuild: { jsx: "automatic" },
      build: { outDir: "out", emptyOutDir: true },
    });
    const files = readdirSync(join(app, "out/assets")).map((f) => [f, readFileSync(join(app, "out/assets", f))]);
    const jsBuf = Buffer.concat(files.filter(([f]) => f.endsWith(".js")).map(([, d]) => d));
    const cssBuf = Buffer.concat(files.filter(([f]) => f.endsWith(".css")).map(([, d]) => d));
    return { jsText: jsBuf.toString("utf8"), jsRaw: jsBuf.length, jsGzip: gzipSync(jsBuf).length, cssRaw: cssBuf.length, cssGzip: gzipSync(cssBuf).length };
  };

  const loadBefore = load();
  const cordwainApp = await runBuild(
    `import { createRoot } from "react-dom/client";
import { style } from "cordwain/style";
function App() {
  return (
    <div {...style({ display: "flex", gap: "md", p: "lg", bg: "raised", r: "md", color: { default: "ink", hover: "accent" } })}>
      <span {...style({ text: "strong" })}>Hello</span>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
`,
    [cordwain({ tokens: false })],
  );
  // Extract exact class names emitted so hand-written app has identical strings.
  const classes = [...cordwainApp.jsText.matchAll(/className:"([^"]+)"/g)].map((m) => m[1]);
  assert.equal(classes.length, 2, "Expected 2 static className strings");

  const handApp = await runBuild(
    `import { createRoot } from "react-dom/client";
function App() {
  return (
    <div className="${classes[0]}">
      <span className="${classes[1]}">Hello</span>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
`,
    [],
  );
  const loadAfter = load();

  const runtimeOverheadRaw = cordwainApp.jsRaw - handApp.jsRaw;
  const runtimeOverheadGzip = cordwainApp.jsGzip - handApp.jsGzip;
  assert.equal(runtimeOverheadRaw, 0, `Expected 0 bytes runtime overhead, got ${runtimeOverheadRaw} B`);

  console.log(
    JSON.stringify(
      {
        command: "node bench/static-only.mjs",
        cordwainJsRawBytes: cordwainApp.jsRaw,
        handWrittenJsRawBytes: handApp.jsRaw,
        runtimeOverheadRawBytes: runtimeOverheadRaw,
        runtimeOverheadGzipBytes: runtimeOverheadGzip,
        cssRawBytes: cordwainApp.cssRaw,
        withinBudget: runtimeOverheadRaw === 0,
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
