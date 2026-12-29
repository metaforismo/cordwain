import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build as viteBuild } from "vite";
import { rollup } from "rollup";
import { build as esbuildBuild, context as esbuildContext } from "esbuild";
import { defaultConfig, defineConfig } from "../../packages/cordwain/src/style/config";
import { insertedRules, removeModule, updateModule } from "../../packages/cordwain/src/style/insert";
import { cordwain as viteCordwain } from "../../packages/cordwain/src/vite";
import { cordwain as rollupCordwain } from "../../packages/cordwain/src/rollup";
import { cordwain as esbuildCordwain, sessionOf as esbuildSessionOf } from "../../packages/cordwain/src/esbuild";
import { cordwain as bunCordwain } from "../../packages/cordwain/src/bun";
import { cordwainLoader, CordwainWebpackPlugin, type WebpackCompilerLike, type WebpackLoaderContext } from "../../packages/cordwain/src/webpack";
import { withCordwain as withNextCordwain } from "../../packages/cordwain/src/next";
import { createMetroAdapter } from "../../packages/cordwain/src/metro";

function makeTempProject(): {
  dir: string;
  tokens: string;
  reader: string;
  bystander: string;
  unrelated: string;
  entryAB: string;
  entryBA: string;
  cleanup: () => void;
} {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-plugin-")));
  const tokens = join(dir, "tokens.ts");
  const reader = join(dir, "reader.ts");
  const bystander = join(dir, "bystander.ts");
  const unrelated = join(dir, "unrelated.ts");
  const entryAB = join(dir, "entry-ab.ts");
  const entryBA = join(dir, "entry-ba.ts");

  writeFileSync(tokens, `export const PAD = 8;\nexport const OTHER = 20;\n`);
  writeFileSync(reader, `import { style } from "cordwain/style";\nimport { PAD } from "./tokens";\nexport const a = style({ p: PAD, bg: "accent" });\n`);
  writeFileSync(bystander, `import { style } from "cordwain/style";\nimport { OTHER } from "./tokens";\nexport const b = style({ w: OTHER, color: "ink" });\n`);
  writeFileSync(unrelated, `import { style } from "cordwain/style";\nexport const c = style({ r: "md", bg: { default: "raised", hover: "overlay" } });\n`);
  writeFileSync(entryAB, `export { a } from "./reader";\nexport { b } from "./bystander";\nexport { c } from "./unrelated";\n`);
  writeFileSync(entryBA, `export { c } from "./unrelated";\nexport { b } from "./bystander";\nexport { a } from "./reader";\n`);

  return {
    dir,
    tokens,
    reader,
    bystander,
    unrelated,
    entryAB,
    entryBA,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

describe("HMR rule lifecycle never leaves stale rules", () => {
  test("updateModule removes dropped rules while keeping shared ones", () => {
    const r1 = ".x-bg-accent:not(#_){background-color:var(--ui-accent)}";
    const r2 = ".x-p-4:not(#_){padding:4px}";
    const r3 = ".x-bg-danger:not(#_){background-color:var(--ui-danger)}";
    updateModule("mod-a", [["", r1], ["", r2]]);
    updateModule("mod-b", [["", r2]]);
    expect(insertedRules()).toContain(r1);
    expect(insertedRules()).toContain(r2);

    // Hot reload mod-a: drop r1, add r3. r2 is still used by mod-b.
    updateModule("mod-a", [["", r3], ["", r2]]);
    expect(insertedRules()).not.toContain(r1);
    expect(insertedRules()).toContain(r2);
    expect(insertedRules()).toContain(r3);

    removeModule("mod-a");
    expect(insertedRules()).not.toContain(r3);
    expect(insertedRules()).toContain(r2);

    removeModule("mod-b");
    expect(insertedRules()).not.toContain(r2);
  });
});

describe("Vite plugin (Vite 6, 7, 8 compatible)", () => {
  test("deterministic CSS bytes regardless of module order", async () => {
    const p = makeTempProject();
    try {
      const buildOrder = async (entry: string, outDir: string) => {
        const plugin = viteCordwain({ fileName: "out.css" });
        await viteBuild({
          root: p.dir,
          configFile: false,
          logLevel: "silent",
          plugins: [plugin],
          build: { outDir, emptyOutDir: true, lib: { entry, formats: ["es"], fileName: "bundle" } },
        });
        return readFileSync(join(p.dir, outDir, "out.css"), "utf8");
      };
      const css1 = await buildOrder(p.entryAB, "dist-ab");
      const css2 = await buildOrder(p.entryBA, "dist-ba");
      expect(css1).toContain(".x-pt-8:not(#_){padding-top:8px}");
      expect(css1).toBe(css2);
    } finally {
      p.cleanup();
    }
  });

  test("constant and config changes recompile only what read them (handleHotUpdate + Vite 7/8 hotUpdate)", () => {
    const p = makeTempProject();
    try {
      const plugin = viteCordwain();
      const api = plugin.api as { session: { compileCount: number; updateConfig: (c: typeof defaultConfig) => string[] } };
      const runTransform = (file: string) => {
        const fn = plugin.transform as unknown as (this: { addWatchFile: (f: string) => void; error: (e: { message: string }) => never }, code: string, id: string) => { code: string } | undefined;
        return fn.call({ addWatchFile: () => undefined, error: (e) => { throw new Error(e.message); } }, readFileSync(file, "utf8"), file);
      };

      runTransform(p.reader);
      runTransform(p.bystander);
      runTransform(p.unrelated);
      expect(api.session.compileCount).toBe(3);

      // Change PAD only -> handleHotUpdate and Vite 7/8 hotUpdate return ONLY reader!
      writeFileSync(p.tokens, `export const PAD = 16;\nexport const OTHER = 20;\n`);
      const modReader = { id: p.reader };
      const modBystander = { id: p.bystander };
      const modUnrelated = { id: p.unrelated };
      const graph = {
        getModulesByFile: (f: string) =>
          f === p.reader ? new Set([modReader]) : f === p.bystander ? new Set([modBystander]) : f === p.unrelated ? new Set([modUnrelated]) : undefined,
      };
      const hmr6 = (plugin.handleHotUpdate as unknown as (ctx: { file: string; modules: unknown[]; server: { moduleGraph: typeof graph } }) => unknown[])({
        file: p.tokens,
        modules: [],
        server: { moduleGraph: graph },
      });
      expect(hmr6).toEqual([modReader]);

      // Re-run all three transforms: ONLY reader recompiles via WASM; bystander & unrelated hit cache!
      const nextReader = runTransform(p.reader);
      runTransform(p.bystander);
      runTransform(p.unrelated);
      expect(nextReader?.code).toContain("x-pt-16");
      expect(api.session.compileCount).toBe(4);

      // Verify Vite 7/8 Environment API `hotUpdate` hook also targets exact reader on next change.
      writeFileSync(p.tokens, `export const PAD = 24;\nexport const OTHER = 20;\n`);
      const hotUpdate = (plugin as unknown as { hotUpdate: (this: { environment: { moduleGraph: typeof graph } }, ctx: { file: string; modules: unknown[] }) => unknown[] }).hotUpdate;
      expect(hotUpdate.call({ environment: { moduleGraph: graph } }, { file: p.tokens, modules: [] })).toEqual([modReader]);

      // Config change invalidates all compiled modules.
      const affectedByConfig = api.session.updateConfig(defineConfig({ prefix: "cw" }));
      expect(affectedByConfig.sort()).toEqual([p.bystander, p.reader, p.unrelated].sort());
    } finally {
      p.cleanup();
    }
  });
});

describe("Rollup plugin", () => {
  test("deterministic CSS bytes and selective constant/config invalidation", async () => {
    const p = makeTempProject();
    try {
      const resolveTs = {
        name: "test-ts-resolve",
        resolveId(source: string, importer?: string) {
          if (!importer || !source.startsWith(".")) return null;
          return join(p.dir, source.endsWith(".ts") ? source : `${source}.ts`);
        },
      };
      const buildOrder = async (input: string) => {
        const plugin = rollupCordwain({ fileName: "styles.css" });
        const bundle = await rollup({ input, plugins: [resolveTs, plugin as never] });
        const { output } = await bundle.generate({ format: "es" });
        const asset = output.find((o) => o.type === "asset" && o.fileName === "styles.css");
        await bundle.close();
        return { css: String(asset && "source" in asset ? asset.source : ""), plugin };
      };
      const r1 = await buildOrder(p.entryAB);
      const r2 = await buildOrder(p.entryBA);
      expect(r1.css).toContain(".x-pt-8:not(#_){padding-top:8px}");
      expect(r1.css).toBe(r2.css);
      expect(r1.plugin.api.session.compileCount).toBe(3);

      // Modify PAD -> watchChange invalidates only reader, bystander & unrelated stay cached.
      writeFileSync(p.tokens, `export const PAD = 16;\nexport const OTHER = 20;\n`);
      r1.plugin.watchChange(p.tokens);
      const b2 = await rollup({ input: p.entryAB, plugins: [resolveTs, r1.plugin as never] });
      const { output: out2 } = await b2.generate({ format: "es" });
      await b2.close();
      expect(r1.plugin.api.session.compileCount).toBe(4);
      const css2 = String((out2.find((o) => o.type === "asset") as { source: string }).source);
      expect(css2).toContain(".x-pt-16:not(#_){padding-top:16px}");
      expect(css2).not.toContain(".x-pt-8:not(#_){padding-top:8px}");

      // Config change recompiles all 3.
      r1.plugin.api.session.updateConfig(defineConfig({ prefix: "cw" }));
      const b3 = await rollup({ input: p.entryAB, plugins: [resolveTs, r1.plugin as never] });
      await b3.generate({ format: "es" });
      await b3.close();
      expect(r1.plugin.api.session.compileCount).toBe(7);
    } finally {
      p.cleanup();
    }
  });
});

describe("esbuild plugin", () => {
  test("deterministic CSS bytes and selective constant/config invalidation", async () => {
    const p = makeTempProject();
    try {
      let css1 = "";
      let css2 = "";
      await esbuildBuild({
        entryPoints: [p.entryAB],
        bundle: true,
        write: false,
        format: "esm",
        plugins: [esbuildCordwain({ onCss: (c) => { css1 = c; } }) as never],
      });
      await esbuildBuild({
        entryPoints: [p.entryBA],
        bundle: true,
        write: false,
        format: "esm",
        plugins: [esbuildCordwain({ onCss: (c) => { css2 = c; } }) as never],
      });
      expect(css1).toContain(".x-pt-8:not(#_){padding-top:8px}");
      expect(css1).toBe(css2);

      // Incremental context rebuild: change PAD only -> compileCount +1, old rule gone!
      let latestCss = "";
      const plugin = esbuildCordwain({ onCss: (c) => { latestCss = c; } });
      const session = esbuildSessionOf(plugin)!;
      const ctx = await esbuildContext({
        entryPoints: [p.entryAB],
        bundle: true,
        write: false,
        format: "esm",
        plugins: [plugin as never],
      });
      try {
        await ctx.rebuild();
        expect(session.compileCount).toBe(3);

        writeFileSync(p.tokens, `export const PAD = 24;\nexport const OTHER = 20;\n`);
        session.invalidateFile(p.tokens);
        await ctx.rebuild();
        expect(session.compileCount).toBe(4);
        expect(latestCss).toContain(".x-pt-24:not(#_){padding-top:24px}");
        expect(latestCss).not.toContain(".x-pt-8:not(#_){padding-top:8px}");

        session.updateConfig(defineConfig({ prefix: "cw" }));
        await ctx.rebuild();
        expect(session.compileCount).toBe(7);
      } finally {
        await ctx.dispose();
      }
    } finally {
      p.cleanup();
    }
  });
});

describe("Bun plugin", () => {
  test("deterministic CSS bytes and selective constant/config invalidation", async () => {
    const p = makeTempProject();
    try {
      const runBun = async (entry: string, plugin = bunCordwain()) => {
        const res = await Bun.build({
          entrypoints: [entry],
          plugins: [plugin as never],
        });
        expect(res.success).toBe(true);
        return { css: plugin.emitCss(), plugin };
      };
      const b1 = await runBun(p.entryAB);
      const b2 = await runBun(p.entryBA);
      expect(b1.css).toContain(".x-pt-8:not(#_){padding-top:8px}");
      expect(b1.css).toBe(b2.css);
      expect(b1.plugin.session.compileCount).toBe(3);

      // Change PAD only -> only reader recompiles on next build.
      writeFileSync(p.tokens, `export const PAD = 32;\nexport const OTHER = 20;\n`);
      b1.plugin.session.invalidateFile(p.tokens);
      const b1Next = await runBun(p.entryAB, b1.plugin);
      expect(b1.plugin.session.compileCount).toBe(4);
      expect(b1Next.css).toContain(".x-pt-32:not(#_){padding-top:32px}");
      expect(b1Next.css).not.toContain(".x-pt-8:not(#_){padding-top:8px}");

      b1.plugin.session.updateConfig(defineConfig({ prefix: "cw" }));
      await runBun(p.entryAB, b1.plugin);
      expect(b1.plugin.session.compileCount).toBe(7);
    } finally {
      p.cleanup();
    }
  });
});

describe("webpack loader and plugin", () => {
  function runLoader(file: string, options: Record<string, unknown>) {
    const deps: string[] = [];
    let outputCode = "";
    let err: Error | null = null;
    const ctx: WebpackLoaderContext = {
      resourcePath: file,
      sourceMap: true,
      getOptions: () => options,
      addDependency: (d) => deps.push(d),
      callback: (e, content) => {
        err = e;
        outputCode = content ?? "";
      },
    };
    cordwainLoader.call(ctx, readFileSync(file, "utf8"));
    if (err) throw err;
    return { code: outputCode, deps };
  }

  test("registers exact dependencies, emits deterministic CSS, removes old rules and recompiles only readers", () => {
    const p = makeTempProject();
    try {
      const emitForOrder = (files: readonly string[], plugin = new CordwainWebpackPlugin({ fileName: "cordwain.css" })) => {
        let emitted = "";
        let watchRunCb: ((c: WebpackCompilerLike) => void) | undefined;
        let processAssetsCb: (() => void) | undefined;
        const compiler: WebpackCompilerLike = {
          options: { resolve: { alias: {} } },
          hooks: {
            watchRun: { tap: (_n, cb) => { watchRunCb = cb; } },
            thisCompilation: {
              tap: (_n, cb) =>
                cb({
                  hooks: { processAssets: { tap: (_opts, fn) => { processAssetsCb = fn; } } },
                  emitAsset: (_name, src) => { emitted = src.source(); },
                  updateAsset: (_name, src) => { emitted = src.source(); },
                  getAsset: () => undefined,
                }),
            },
          },
        };
        plugin.apply(compiler);
        const depsByFile: Record<string, string[]> = {};
        for (const f of files) {
          const { deps } = runLoader(f, { session: plugin.session });
          depsByFile[f] = deps;
        }
        processAssetsCb?.();
        return { css: emitted, plugin, depsByFile, triggerWatch: (modified: string[]) => watchRunCb?.({ ...compiler, modifiedFiles: new Set(modified) }), triggerEmit: () => { processAssetsCb?.(); return emitted; } };
      };

      const w1 = emitForOrder([p.reader, p.bystander, p.unrelated]);
      const w2 = emitForOrder([p.unrelated, p.bystander, p.reader]);
      expect(w1.css).toBe(w2.css);
      expect(w1.css).toContain(".x-pt-8:not(#_){padding-top:8px}");
      expect(w1.depsByFile[p.reader]).toContain(p.tokens);
      expect(w1.depsByFile[p.unrelated]).toEqual([]);
      expect(w1.plugin.session.compileCount).toBe(3);

      // Modify PAD -> watchRun invalidates only reader, rebuild drops old x-pt-8 rule!
      writeFileSync(p.tokens, `export const PAD = 28;\nexport const OTHER = 20;\n`);
      w1.triggerWatch([p.tokens]);
      for (const f of [p.reader, p.bystander, p.unrelated]) runLoader(f, { session: w1.plugin.session });
      expect(w1.plugin.session.compileCount).toBe(4);
      const css2 = w1.triggerEmit();
      expect(css2).toContain(".x-pt-28:not(#_){padding-top:28px}");
      expect(css2).not.toContain(".x-pt-8:not(#_){padding-top:8px}");

      // Config change recompiles all 3.
      w1.plugin.session.updateConfig(defineConfig({ prefix: "cw" }));
      for (const f of [p.reader, p.bystander, p.unrelated]) runLoader(f, { session: w1.plugin.session });
      expect(w1.plugin.session.compileCount).toBe(7);
    } finally {
      p.cleanup();
    }
  });
});

describe("Next.js plugin (webpack + Turbopack loader rule)", () => {
  test("wires both webpack and Turbopack rules with deterministic CSS and selective invalidation", () => {
    const p = makeTempProject();
    try {
      const turboCss = join(p.dir, "out/turbopack.css");
      const nextCfg = withNextCordwain({ reactStrictMode: true }, { outputCSS: turboCss });

      // 1. Verify Turbopack config structure and run its loader rule directly.
      expect(nextCfg.turbopack.resolveAlias?.["virtual:cordwain/helpers"]).toBeTruthy();
      const rule = nextCfg.turbopack.rules?.["*.{ts,tsx,js,jsx,mts,mjs}"];
      expect(rule?.loaders.length).toBe(1);
      const loaderOpts = rule!.loaders[0]!.options!;
      const runTurboLoader = (file: string) => {
        const deps: string[] = [];
        let code = "";
        cordwainLoader.call(
          {
            resourcePath: file,
            sourceMap: false,
            getOptions: () => ({ ...loaderOpts, session: nextCfg._cordwainSession }),
            addDependency: (d) => deps.push(d),
            callback: (e, c) => {
              if (e) throw e;
              code = c ?? "";
            },
          },
          readFileSync(file, "utf8"),
        );
        return { code, deps };
      };

      runTurboLoader(p.reader);
      runTurboLoader(p.bystander);
      runTurboLoader(p.unrelated);
      const cssA = readFileSync(turboCss, "utf8");
      expect(cssA).toContain(".x-pt-8:not(#_){padding-top:8px}");
      expect(nextCfg._cordwainSession!.compileCount).toBe(3);

      // Re-run in reversed order with fresh Next config -> byte-identical CSS!
      const turboCssB = join(p.dir, "out/turbopack-b.css");
      const nextCfgB = withNextCordwain({}, { outputCSS: turboCssB });
      for (const f of [p.unrelated, p.bystander, p.reader]) {
        cordwainLoader.call(
          {
            resourcePath: f,
            sourceMap: false,
            getOptions: () => ({ outputCSS: turboCssB, session: nextCfgB._cordwainSession }),
            callback: (e) => { if (e) throw e; },
          },
          readFileSync(f, "utf8"),
        );
      }
      expect(readFileSync(turboCssB, "utf8")).toBe(cssA);

      // Change PAD -> only reader recompiles under Next Turbopack loader!
      writeFileSync(p.tokens, `export const PAD = 40;\nexport const OTHER = 20;\n`);
      nextCfg._cordwainSession!.invalidateFile(p.tokens);
      for (const f of [p.reader, p.bystander, p.unrelated]) runTurboLoader(f);
      expect(nextCfg._cordwainSession!.compileCount).toBe(4);
      expect(readFileSync(turboCss, "utf8")).toContain(".x-pt-40:not(#_){padding-top:40px}");
      expect(readFileSync(turboCss, "utf8")).not.toContain(".x-pt-8:not(#_){padding-top:8px}");

      // 2. Verify webpack hook adds aliases, rule, and CordwainWebpackPlugin.
      const wpCfg = nextCfg.webpack({ resolve: {}, module: { rules: [] }, plugins: [] }, { dev: false, isServer: false });
      expect(wpCfg.resolve?.alias?.["virtual:cordwain/helpers"]).toBeTruthy();
      expect(wpCfg.module?.rules?.length).toBe(1);
      expect(wpCfg.plugins?.length).toBe(1);
    } finally {
      p.cleanup();
    }
  });
});

describe("Metro adapter interface (step 2 foundation)", () => {
  test("cacheKey tracks config and read constants and invalidates only readers", () => {
    const p = makeTempProject();
    try {
      const metro = createMetroAdapter({ target: "web" });
      const r1 = metro.transform(readFileSync(p.reader, "utf8"), p.reader);
      metro.transform(readFileSync(p.bystander, "utf8"), p.bystander);
      const kReaderBefore = r1.cacheKey;
      const kUnrelatedBefore = metro.cacheKey(p.unrelated, readFileSync(p.unrelated, "utf8"));

      writeFileSync(p.tokens, `export const PAD = 36;\nexport const OTHER = 20;\n`);
      expect(metro.invalidate(p.tokens)).toEqual([p.reader]);
      expect(metro.cacheKey(p.reader, readFileSync(p.reader, "utf8"))).not.toBe(kReaderBefore);
      expect(metro.cacheKey(p.unrelated, readFileSync(p.unrelated, "utf8"))).toBe(kUnrelatedBefore);
    } finally {
      p.cleanup();
    }
  });
});
