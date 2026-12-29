/** Loads the phone kit as the build makes it: its styles compiled to native tables, `react-native` replaced by a mock. */
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compileKit, KIT_FILE } from "../../packages/cordwain/kit-compile";
import * as mock from "./rn-mock";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const platform = here("../../packages/cordwain/src/kit-native/platform.ts");

plugin({
  name: "cordwain-kit-test",
  setup(build) {
    build.module("react-native", () => ({ exports: { ...mock }, loader: "object" }));
    build.onLoad({ filter: KIT_FILE }, ({ path }) => {
      const source = readFileSync(path, "utf8");
      const code = compileKit(source, path, here("../../packages/cordwain/compiler.wasm")) ?? source;
      return { contents: code.replaceAll('"#platform"', JSON.stringify(platform)), loader: path.endsWith("x") ? "tsx" : "ts" };
    });
  },
});
