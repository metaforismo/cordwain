/**
 * Metro & Next.js plugin tests (Point 6):
 * - Metro: cache key holds config + configFile + read constant hashes (ignores unread constants),
 *   Fast Refresh preserves React component state across style edits, Expo & bare RN config detection,
 *   platform routing (ios/android/web), and monorepo workspace constant imports.
 * - Next.js: webpack (client + server) and Turbopack loader rules, React Server Components
 *   (`style()` compiles with ZERO client code, renders with `react-dom/server`, emits CSS rules).
 */
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transformSync } from "esbuild";
import React, { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultConfig, defineConfig } from "../../packages/cordwain/src/style/config";
import { dyn, is, merge } from "../../packages/cordwain/src/style/helpers";
import { createTable, nativeEnvStore, resolveProps, resolveStyle, useEnv } from "../../packages/cordwain/src/native";
import {
  getCacheKey,
  metroTransform,
  withCordwain as withMetroCordwain,
  type MetroUpstreamTransformer,
} from "../../packages/cordwain/src/metro";
import { withCordwain as withNextCordwain } from "../../packages/cordwain/src/next";
import { cordwainLoader, type WebpackLoaderContext } from "../../packages/cordwain/src/webpack";
import { Text, View, renderRN } from "./rn-test-renderer";

describe("Metro plugin (cache keys, Fast Refresh, Expo/bare, monorepos)", () => {
  test("cacheKey tracks config, configFile, and ONLY read constants (ignores unread exports)", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-metro-")));
    try {
      const cfgFile = join(dir, "cordwain.config.json");
      const tokensFile = join(dir, "tokens.ts");
      const cardFile = join(dir, "Card.tsx");
      writeFileSync(cfgFile, JSON.stringify({ prefix: "ui" }));
      writeFileSync(tokensFile, `export const PAD = 12;\nexport const UNUSED = 99;\n`);
      writeFileSync(
        cardFile,
        `import { style } from "cordwain";\nimport { PAD } from "./tokens";\nexport function Card() { return <View {...style({ p: PAD, bg: "raised" })} />; }\n`,
      );

      const metro = withMetroCordwain(
        { projectRoot: dir, transformer: { babelTransformerPath: "@expo/metro-config/babel-transformer" } },
        { configFile: cfgFile },
      );
      expect(metro._cordwain.projectKind).toBe("expo");
      expect(metro.resolver.unstable_enablePackageExports).toBe(true);
      expect(metro.transformer.babelTransformerPath).toContain("transformer");

      const src = readFileSync(cardFile, "utf8");
      const r1 = metro._cordwain.transform(src, cardFile, { platform: "ios" });
      expect(r1.code).toContain('"paddingTop":12');
      expect(r1.target).toBe("ios");
      const k1 = r1.cacheKey;
      const globalKey1 = getCacheKey();

      // Changing UNUSED constant does NOT change Card's cacheKey or recompile Card!
      writeFileSync(tokensFile, `export const PAD = 12;\nexport const UNUSED = 777;\n`);
      expect(metro._cordwain.invalidate(tokensFile)).toEqual([]);
      expect(metro._cordwain.cacheKey(cardFile, src, "ios")).toBe(k1);

      // Changing PAD DOES change Card's cacheKey and invalidates Card!
      writeFileSync(tokensFile, `export const PAD = 24;\nexport const UNUSED = 777;\n`);
      expect(metro._cordwain.invalidate(tokensFile)).toEqual([cardFile]);
      const k2 = metro._cordwain.cacheKey(cardFile, src, "ios");
      expect(k2).not.toBe(k1);
      const r2 = metro._cordwain.transform(src, cardFile, { platform: "ios" });
      expect(r2.code).toContain('"paddingTop":24');

      // Changing configFile or config busts BOTH global getCacheKey() and file cacheKey!
      writeFileSync(cfgFile, JSON.stringify({ prefix: "cw" }));
      expect(getCacheKey()).not.toBe(globalKey1);
      metro._cordwain.updateConfig(defineConfig({ prefix: "cw" }));
      expect(metro._cordwain.cacheKey(cardFile, src, "ios")).not.toBe(k2);

      // Universal Expo web platform compiles to CSS className while iOS compiles to frozen StyleSheet!
      const webOut = metro._cordwain.transform(src, cardFile, { platform: "web" });
      expect(webOut.target).toBe("web");
      expect(webOut.code).toContain("x-pt-24");
      expect(webOut.code).not.toContain("__cwTable");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("bare project detection, upstream Babel delegation, and monorepo workspace constant imports", () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-mono-")));
    try {
      const pkgTokens = join(root, "packages/tokens");
      const appMobile = join(root, "apps/mobile");
      mkdirSync(pkgTokens, { recursive: true });
      mkdirSync(appMobile, { recursive: true });

      writeFileSync(join(root, "package.json"), JSON.stringify({ name: "mono", private: true, workspaces: ["packages/*", "apps/*"] }));
      writeFileSync(join(pkgTokens, "package.json"), JSON.stringify({ name: "@acme/tokens", main: "./index.ts" }));
      writeFileSync(join(pkgTokens, "index.ts"), `export const CARD_PAD = 18;\nexport const CARD_RADIUS = 14;\n`);
      writeFileSync(join(appMobile, "package.json"), JSON.stringify({ name: "mobile", dependencies: { "react-native": "0.80.0" } }));

      const screenFile = join(appMobile, "Screen.tsx");
      const screenSrc = `import { style } from "cordwain";
import { CARD_PAD, CARD_RADIUS } from "@acme/tokens";
export function Screen() { return <View {...style({ p: CARD_PAD, r: CARD_RADIUS })} />; }`;
      writeFileSync(screenFile, screenSrc);

      let upstreamSawCode = "";
      const mockUpstream: MetroUpstreamTransformer = {
        getCacheKey: () => "mock-upstream-v1",
        transform(args) {
          upstreamSawCode = args.src;
          return { ast: null, code: args.src };
        },
      };

      const metro = withMetroCordwain(
        { projectRoot: appMobile },
        {
          extraNodeModules: { "@acme/tokens": pkgTokens },
          upstreamTransformer: mockUpstream,
        },
      );
      expect(metro._cordwain.projectKind).toBe("bare");
      expect(metro.watchFolders).toContain(root);
      expect(metro.resolver.extraNodeModules?.["@acme/tokens"]).toBe(pkgTokens);

      // Run real Metro `transform({ filename, src, options })` entry point
      metroTransform({
        filename: screenFile,
        src: screenSrc,
        options: { dev: true, platform: "android", projectRoot: appMobile },
      });
      expect(upstreamSawCode).toContain('"paddingTop":18');
      expect(upstreamSawCode).toContain('"borderRadius":14');
      expect(upstreamSawCode).not.toContain("__cwSub");

      // Edit monorepo package constant -> invalidates screen in apps/mobile!
      const kBefore = metro._cordwain.cacheKey(screenFile, screenSrc, "android");
      writeFileSync(join(pkgTokens, "index.ts"), `export const CARD_PAD = 28;\nexport const CARD_RADIUS = 14;\n`);
      expect(metro._cordwain.invalidate(join(pkgTokens, "index.ts"))).toEqual([screenFile]);
      expect(metro._cordwain.cacheKey(screenFile, screenSrc, "android")).not.toBe(kBefore);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("Fast Refresh keeps React state across static and reactive style edits", () => {
    nativeEnvStore.resetForTests();
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-fr-")));
    try {
      const compFile = join(dir, "Counter.tsx");
      const metro = withMetroCordwain({ projectRoot: dir });

      const evalCounter = (code: string) => {
        const compiled = metro._cordwain.transform(code, compFile, { platform: "ios", dev: true });
        const stripped = compiled.code.replace(/^import\s+[^;]+;\s*/gm, "");
        const js = transformSync(stripped, { loader: "tsx", format: "cjs", jsx: "transform", jsxFactory: "React.createElement" }).code;
        const mod = { exports: {} as { Counter: React.FC; getInc: () => () => void } };
        new Function(
          "module",
          "exports",
          "React",
          "useState",
          "View",
          "Text",
          "__cwTable",
          "__cwSub",
          "__cwStyle",
          "__cwProps",
          js,
        )(mod, mod.exports, React, useState, View, Text, createTable, useEnv, resolveStyle, resolveProps);
        return { mod: mod.exports, compiled: compiled.code };
      };

      // Version 1: static + reactive styles with stateful counter (`useState(0)`)
      const v1 = evalCounter(`
import { style } from "cordwain";
let incFn = () => {};
export const getInc = () => incFn;
export function Counter() {
  const [n, setN] = useState(0);
  incFn = () => setN((x) => x + 1);
  return (
    <View testID="box" {...style({ p: 8, bg: "raised" })}>
      <Text testID="val" {...style({ r: 4 })}>{String(n)}</Text>
    </View>
  );
}
`);
      // Version 2: edit styles (p: 8 -> 20, r: 4 -> 12, bg: "raised" -> "overlay")
      const v2 = evalCounter(`
import { style } from "cordwain";
let incFn = () => {};
export const getInc = () => incFn;
export function Counter() {
  const [n, setN] = useState(0);
  incFn = () => setN((x) => x + 1);
  return (
    <View testID="box" {...style({ p: 20, bg: "overlay" })}>
      <Text testID="val" {...style({ r: 12 })}>{String(n)}</Text>
    </View>
  );
}
`);
      // Hook signature stays identical across edits (`__cwSub(3)` + `useState(0)`)!
      expect(v1.compiled.match(/__cwSub\(\d+\)/g)).toEqual(["__cwSub(3)"]);
      expect(v2.compiled.match(/__cwSub\(\d+\)/g)).toEqual(["__cwSub(3)"]);

      // Fast Refresh proxy delegates to latest hot-reloaded implementation while keeping React fiber identity!
      let activeImpl = v1.mod.Counter;
      const RefreshProxy: React.FC = () => activeImpl({});

      const tree = renderRN(createElement(RefreshProxy));
      try {
        tree.act(() => {
          v1.mod.getInc()();
          v1.mod.getInc()();
          v1.mod.getInc()();
        });
        expect(tree.findByTestID("val").children).toEqual(["3"]);
        expect((tree.findByTestID("box").props.style as Record<string, unknown>).paddingTop).toBe(8);

        // Hot-swap component implementation (simulating Metro Fast Refresh preserving fiber & hook state)
        activeImpl = v2.mod.Counter;
        tree.update(createElement(RefreshProxy));

        // State stayed at 3 while styles updated cleanly to p: 20 and r: 12!
        expect(tree.findByTestID("val").children).toEqual(["3"]);
        expect((tree.findByTestID("box").props.style as Record<string, unknown>).paddingTop).toBe(20);
        expect((tree.findByTestID("val").props.style as Record<string, unknown>).borderRadius).toBe(12);
      } finally {
        tree.unmount();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Next.js plugin: webpack, Turbopack, and React Server Components (zero client code)", () => {
  function runLoader(
    file: string,
    code: string,
    options: Record<string, unknown>,
    ctxExtra: Partial<WebpackLoaderContext> = {},
  ): string {
    let out = "";
    let err: Error | null = null;
    const ctx: WebpackLoaderContext = {
      resourcePath: file,
      sourceMap: false,
      mode: "development",
      getOptions: () => options,
      callback: (e, content) => {
        err = e;
        out = content ?? "";
      },
      ...ctxExtra,
    };
    cordwainLoader.call(ctx, code);
    if (err) throw err;
    return out;
  }

  test("Server Components compile with ZERO client code in dev & prod across webpack and Turbopack, and emit CSS", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-next-rsc-")));
    try {
      const cssFile = join(dir, "out/app.css");
      const rscFile = join(dir, "app/page.tsx");
      const clientFile = join(dir, "app/counter.tsx");
      mkdirSync(join(dir, "app"), { recursive: true });

      const rscSource = `import { style, variants } from "cordwain";
const badge = variants({
  base: { px: 8, py: 4, r: "full" },
  tone: { accent: { bg: "accent", color: "on-accent" } },
  default: { tone: "accent" },
});
export function ServerPage({ width }: { width: number }) {
  return (
    <main {...style({ p: 16, bg: "raised", w: width })}>
      <span {...style(badge({ tone: "accent" }))}>Server</span>
    </main>
  );
}`;
      const clientSource = `"use client";
import { style } from "cordwain";
export function ClientChip() {
  return <button {...style({ px: 12, bg: "control" })}>Tap</button>;
}`;
      writeFileSync(rscFile, rscSource);
      writeFileSync(clientFile, clientSource);

      const nextCfg = withNextCordwain({}, { outputCSS: cssFile, config: defaultConfig });

      // 1. Webpack server/RSC build in dev mode (`dev: true, isServer: true`)
      const wpServer = nextCfg.webpack({ resolve: {}, module: { rules: [] }, plugins: [] }, { dev: true, isServer: true });
      const serverRule = wpServer.module!.rules![0] as { use: [{ options: Record<string, unknown> }] };
      const rscWpOut = runLoader(rscFile, rscSource, serverRule.use[0].options, { target: "node" });

      expect(rscWpOut).not.toContain("use client");
      expect(rscWpOut).not.toContain("virtual:cordwain/insert");
      expect(rscWpOut).not.toContain("updateModule");
      expect(rscWpOut).not.toContain("document");
      expect(rscWpOut).not.toContain("useState");
      expect(rscWpOut).toContain("x-pt-16");
      expect(rscWpOut).toContain("x-bg-raised");
      expect(rscWpOut).toContain("x-bg-accent");

      // Execute compiled Server Component directly with react-dom/server (no browser/DOM!)
      const stripped = rscWpOut.replace(/^import\s+[^;]+;\s*/gm, "");
      const js = transformSync(stripped, { loader: "tsx", format: "cjs", jsx: "transform", jsxFactory: "React.createElement" }).code;
      const mod = { exports: {} as { ServerPage: React.FC<{ width: number }> } };
      new Function("module", "exports", "React", "__merge", "__dyn", "__is", js)(mod, mod.exports, React, merge, dyn, is);
      const html = renderToStaticMarkup(createElement(mod.exports.ServerPage, { width: 420 }));
      expect(html).toContain('class="x-pt-16 x-pb-16 x-ps-16 x-pe-16 x-bg-raised x-w-var"');
      expect(html).toContain("--x-w:420px");
      expect(html).toContain("x-bg-accent");
      expect(html).toContain(">Server</span>");

      // 2. Turbopack rule (RSC file vs "use client" file)
      const turboOpts = nextCfg.turbopack.rules!["*.{ts,tsx,js,jsx,mts,mjs}"]!.loaders[0]!.options!;
      const rscTurboOut = runLoader(rscFile, rscSource, { ...turboOpts, session: nextCfg._cordwainSession }, { _module: { layer: "rsc" } });
      expect(rscTurboOut).not.toContain("virtual:cordwain/insert");
      expect(rscTurboOut).not.toContain("updateModule");

      const clientTurboOut = runLoader(clientFile, clientSource, { ...turboOpts, dev: true, session: nextCfg._cordwainSession });
      expect(clientTurboOut.startsWith('"use client";')).toBe(true);
      expect(clientTurboOut).toContain("virtual:cordwain/insert");

      // 3. Emitted CSS stylesheet contains rules from BOTH Server Component and Client Component!
      const emittedCss = readFileSync(cssFile, "utf8");
      expect(emittedCss).toContain(".x-pt-16:not(#_){padding-top:16px}");
      expect(emittedCss).toContain(".x-bg-accent:not(#_){background-color:var(--ui-accent)}");
      expect(emittedCss).toContain(".x-bg-control:not(#_){background-color:var(--ui-control)}");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
