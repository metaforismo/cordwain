import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { getWasmCompiler } from "./src/compiler/wasm";
import { defaultConfig, themeCss } from "./src/style/config";
import { cordwain } from "./src/vite";

const src = (path: string) => fileURLToPath(new URL(`./src/${path}`, import.meta.url));
const wasmFile = fileURLToPath(new URL("./compiler.wasm", import.meta.url));

/** Emits theme tokens, platform capability matrix JSON, and the compiled Rust WebAssembly compiler into dist/. */
const assets: Plugin = {
  name: "cordwain-assets",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "tokens.css", source: themeCss(defaultConfig) });
    this.emitFile({ type: "asset", fileName: "compiler.wasm", source: readFileSync(wasmFile) });
    const matrix = getWasmCompiler(wasmFile).platformMatrixJson();
    this.emitFile({ type: "asset", fileName: "platform-matrix.json", source: `${matrix}\n` });
  },
};

export default defineConfig({
  plugins: [cordwain({ fileName: "styles.css", tokens: false }), react(), assets],
  build: {
    outDir: "dist",
    target: "es2022",
    minify: false,
    lib: {
      formats: ["es"],
      entry: {
        index: src("index.ts"),
        style: src("style/index.ts"),
        logic: src("logic/index.ts"),
        motion: src("motion/index.ts"),
        theme: src("theme/index.ts"),
        native: src("native/index.ts"),
        vite: src("vite/index.ts"),
        webpack: src("webpack/index.ts"),
        next: src("next/index.ts"),
        metro: src("metro/index.ts"),
        "metro-transformer": src("metro/transformer.ts"),
        esbuild: src("esbuild/index.ts"),
        bun: src("bun/index.ts"),
        rollup: src("rollup/index.ts"),
        mcp: src("mcp/index.ts"),
        cli: src("cli/index.ts"),
        helpers: src("style/helpers.ts"),
        insert: src("style/insert.ts"),
        codemod: src("codemod/index.ts"),
      },
    },
    rollupOptions: { external: [/^react/, "vite", "typescript", "esbuild", "rollup", /^node:/], output: { chunkFileNames: "shared/[name].js" } },
  },
});
