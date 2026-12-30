import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, setup } from "./kit-utils";
import { readFileSync } from "node:fs";

const kit = await import("../../packages/cordwain/src/kit-native");
const missing: { name: string; prop?: string; reason: string; instead: string }[] =
  JSON.parse(readFileSync(new URL("../../packages/cordwain/src/kit-native/missing.json", import.meta.url), "utf8"));
setup();

test("every absent component imports without throwing", () => {
  for (const { name, prop } of missing) if (!prop) expect(typeof Reflect.get(kit, name), name).toBe("function");
});

for (const dev of [true, false]) test("Dialog throws only at render, development=" + dev, () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "__DEV__");
  Object.assign(globalThis, { __DEV__: dev });
  try {
    const element = h(kit.Dialog, { "not on the phone": undefined as never });
    expect(() => render(element)).toThrow(dev
      ? "Dialog does not exist on the phone. Not built for the phone yet. Use Modal from react-native with a Card inside."
      : "Dialog: not on the phone");
  } finally {
    if (prior) Object.defineProperty(globalThis, "__DEV__", prior);
    else Reflect.deleteProperty(globalThis, "__DEV__");
  }
});
