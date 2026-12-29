// The same page in the three ways a style can be made: compiled while developing, compiled in a build, and at run time.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, loadConfigFromFile, preview } from "vite";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

/** The site as it is published: built, and served as files. */
export async function startSite() {
  const outDir = mkdtempSync(join(tmpdir(), "cordwain-site-"));
  const configFile = here("../../site/vite.config.ts");
  await build({ configFile, logLevel: "warn", build: { outDir } });
  const server = await preview({ configFile, logLevel: "warn", build: { outDir }, preview: { port: 0, strictPort: false } });
  return {
    kind: "site", url: `http://localhost:${server.httpServer.address().port}/`, outDir,
    async close() {
      await server.close();
      rmSync(outDir, { recursive: true, force: true });
    },
  };
}

export async function startServer(kind, { createServer, react, root = here("page") }) {
  // The plugin is TypeScript. Vite's own loader reads it.
  const { config } = await loadConfigFromFile({ command: "serve", mode: "development" }, here("../../site/vite.config.ts"));
  const [plugin] = config.plugins.flat().filter((p) => p?.name === "cordwain-style");
  const outDir = mkdtempSync(join(tmpdir(), "cordwain-page-"));
  const base = { configFile: false, root, logLevel: "warn", resolve: config.resolve, plugins: [...(kind === "runtime" ? [] : [plugin]), react()], cacheDir: join(outDir, "cache"), server: { port: 0, fs: { strict: false }, hmr: false, watch: null }, build: { outDir: join(outDir, "dist"), emptyOutDir: true } };
  const server = kind === "built" ? (await build(base), await preview({ ...base, preview: { port: 0 } })) : await (await createServer(base)).listen();
  const { port } = server.httpServer.address();
  return {
    kind, url: `http://localhost:${port}/`, outDir: base.build.outDir,
    async close() {
      await server.close();
      rmSync(outDir, { recursive: true, force: true });
    },
  };
}
