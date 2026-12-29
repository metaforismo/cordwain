import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { defaultConfig, themeCss } from "./src/style/config";
import { cordwain } from "./src/vite";

const src = (path: string) => fileURLToPath(new URL(`./src/${path}`, import.meta.url));

/** The variables in a file of their own: an app with the plugin writes its own set. */
const tokens: Plugin = {
  name: "cordwain-tokens",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "tokens.css", source: themeCss(defaultConfig) });
  },
};

export default defineConfig({
  plugins: [cordwain({ fileName: "styles.css", tokens: false }), react(), tokens],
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
