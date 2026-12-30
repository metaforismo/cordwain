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

test("Button leaves host bundle decoding out of the phone kit", async () => {
  const bundle = await build({
    stdin: { contents: 'export { Button } from "cordwain";', resolveDir: fileURLToPath(new URL("../../", import.meta.url)) },
    conditions: ["react-native"],
    tsconfigRaw: { compilerOptions: {} },
    external: ["react", "react-native", "react-native-safe-area-context"],
    bundle: true,
    format: "esm",
    write: false,
  });
  const retained = bundle.outputFiles[0]!.text.match(/decodeHostBundle|HostStyleEngine/g);
  expect(retained).toBeNull();
});
