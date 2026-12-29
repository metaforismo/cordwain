import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { cordwain } from "../packages/cordwain/src/vite";

const src = (path: string) => fileURLToPath(new URL(`../packages/cordwain/src/${path}`, import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [cordwain({ themeScript: true }), react()],
  resolve: {
    alias: [
      { find: /^cordwain$/, replacement: src("index.ts") },
      { find: /^cordwain\/(style|logic|motion|theme|native)$/, replacement: src("$1/index.ts") },
    ],
    dedupe: ["react", "react-dom"],
  },
  server: { port: 5288, strictPort: true, fs: { strict: false } },
  build: { outDir: "dist", emptyOutDir: true },
});
