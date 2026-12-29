/** The phone kit, built beside the web one: its styles are compiled to native tables, and the web output is not touched. */
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { compileKit, KIT_FILE } from "./kit-compile";

const src = (path: string) => fileURLToPath(new URL(`./src/${path}`, import.meta.url));
const wasmFile = fileURLToPath(new URL("./compiler.wasm", import.meta.url));

const kit: Plugin = {
  name: "cordwain-kit-native",
  enforce: "pre",
  resolveId(id) {
    // The runtime and the styles are the ones of `cordwain/native` and `cordwain/style`, not a second copy.
    if (id === "../native") return { id: "./native.js", external: true };
    if (id === "../style" || id === "../style/config") return { id: "./style.js", external: true };
    return undefined;
  },
  transform(code, id) {
    if (!KIT_FILE.test(id)) return undefined;
    const out = compileKit(code, id, wasmFile);
    return out === null ? undefined : { code: out, map: null };
  },
};

export default defineConfig({
  plugins: [kit],
  esbuild: { jsx: "automatic" },
  build: {
    outDir: "dist",
    emptyOutDir: false,
    target: "es2022",
    minify: false,
    lib: {
      formats: ["es"],
      entry: {
        "kit-native": src("kit-native/index.ts"),
        "kit-platform": src("kit-native/platform.ts"),
        "kit-platform-welt": src("kit-native/platform-welt.tsx"),
        reanimated: src("native/reanimated.ts"),
      },
    },
    rollupOptions: { external: [/^react/, /^welt\//, "#platform"], output: { chunkFileNames: "shared/kit-[name].js" } },
  },
});
