import { expect, test } from "bun:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

test("the published React Native entry resolves every internal import", async () => {
  const bundle = await build({
    stdin: { contents: 'export * from "cordwain";', resolveDir: fileURLToPath(new URL("../../", import.meta.url)) },
    conditions: ["react-native"],
    tsconfigRaw: { compilerOptions: {} },
    external: ["react", "react-native", "react-native-safe-area-context"],
    bundle: true,
    format: "esm",
    write: false,
    metafile: true,
  });
  expect(Object.keys(bundle.metafile.inputs).some(path => path.endsWith("dist/kit-native.js"))).toBe(true);
});
