import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { strict as assert } from "node:assert";
import { createElement as h } from "react";
import { compileKit, KIT_FILE } from "../../packages/cordwain/kit-compile";
import { makeHostComponent, renderRN } from "./rn-test-renderer";

const root = resolve(import.meta.dir, "../../packages/cordwain");
const env = { colorScheme: "light", platform: "ios", fontScale: 1, window: { width: 390, height: 844 }, isRTL: false, reduceMotion: false, highContrast: false };
plugin({
  name: "overlay-welt",
  setup(build) {
    build.module("welt/native", () => ({
      loader: "object",
      exports: {
        ...Object.fromEntries(["View","Text","Pressable","TextField","TextArea","Scroll","Image","Switch","ProgressView"].map(key => [key, makeHostComponent(key, "welt-"+key.toLowerCase())])),
        getNativeEnvironment: () => env, useNativeEnvironment: () => env,
      },
    }));
    build.onLoad({ filter: KIT_FILE }, ({ path }) => {
      const source = readFileSync(path, "utf8");
      const code = compileKit(source, path, resolve(root, "compiler.wasm")) ?? source;
      return { contents: code.replaceAll('"#platform"', JSON.stringify(resolve(root, "src/kit-native/platform-welt.tsx"))), loader: path.endsWith("x") ? "tsx" : "ts" };
    });
  },
});
await import("../../packages/cordwain/src/kit-native/kit");
const { useOverlay } = await import("../../packages/cordwain/src/kit-native/overlay");
const { PortalHost, usePortalHost } = await import("../../packages/cordwain/src/kit-native/portal");
const { View } = await import("../../packages/cordwain/src/kit-native/platform-welt");
function Child() {
  assert.ok(usePortalHost());
  return h(View, { testID: "inside" });
}
let count = 0;
function Sample({ open }: { open: boolean }) {
  return useOverlay({ open, onClose: () => count++ }).draw(h(Child));
}
for (const hosted of [false, true]) {
  const page = (open: boolean) => hosted ? h(PortalHost, { children: h(Sample, { open }) }) : h(Sample, { open });
  const tree = renderRN(page(true));
  assert.equal(tree.findByTestID("inside").type, "View");
  const press = tree.findAll(n => n.type === "Pressable")[0]?.props.onPress;
  if (typeof press !== "function") throw new Error("Missing backdrop");
  count = 0;
  tree.act(() => { press(); press(); });
  assert.equal(count, 1);
  tree.update(page(false));
  assert.equal(tree.findAll(n => n.props.testID === "inside").length, 0);
  tree.unmount();
}
