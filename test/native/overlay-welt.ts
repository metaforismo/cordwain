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

Object.assign(env, { keyboardHeight: 0, safeArea: { top: 24, bottom: 20, left: 0, right: 0 } });
const { Sheet } = await import("../../packages/cordwain/src/kit-native/dialog");
for (const hosted of [false, true]) {
  let closed = 0;
  const sheet = h(Sheet, { open: true, title: "Train", stops: [320], onClose: () => closed++ });
  const tree = renderRN(hosted ? h(PortalHost, { children: sheet }) : sheet);
  const panel = tree.findAll(n => n.props.accessibilityRole === "dialog")[0]!;
  assert.equal((panel.props.style as {paddingBottom:number}).paddingBottom, 20);
  const pan = panel.props.onPan;
  if (typeof pan !== "function") throw new Error("Missing sheet pan");
  for (const state of ["began", "changed", "ended"]) {
    tree.act(() => pan({ state, translationY: 260, velocityY: 200, translationX: 0, velocityX: 0 }));
  }
  assert.equal(closed, 1);
  tree.unmount();
}

import { checkSheetLayout } from "./sheet-layout";
for (const hosted of [false, true]) for (const large of [false, true]) {
  env.fontScale = large ? 2 : 1;
  const sheet = h(Sheet, { open: true, title: "Departure", stops: [320], footer: "Save", onClose() {} }, "Train");
  const tree = renderRN(hosted ? h(PortalHost, { children: sheet }) : sheet);
  checkSheetLayout(tree, true, large);
  tree.unmount();
}

const { Dialog, ActionSheet, AlertDialog } = await import("../../packages/cordwain/src/kit-native/dialog");
for (const hosted of [false, true]) {
  const common = { title: "Train", open: true, onClose() {} };
  for (const child of [h(Dialog, common), h(AlertDialog, { ...common, description: "Leave?", confirm: "Leave", onConfirm() {} }),
    h(ActionSheet, { ...common, items: [] })]) {
    const tree = renderRN(hosted ? h(PortalHost, { children: child }) : child);
    assert.equal(tree.findAll(n => n.props.accessibilityLabel === "Train" && !!n.props.accessibilityRole).length, 1);
    tree.unmount();
  }
}

const { Menu, ContextMenu, Popover, Tooltip, HoverCard } = await import("../../packages/cordwain/src/kit-native/menu");
const { Button } = await import("../../packages/cordwain/src/kit-native/button");
const trigger = (props: object) => h(Button, props, "Open");
for (const hosted of [false, true]) {
  for (const child of [h(Menu, { trigger, items: [] }), h(ContextMenu, { children: trigger, label: "Trip", items: [] }),
    h(Popover, { trigger, label: "Trip", children: "Details" }), h(Tooltip, { children: trigger, text: "Help" }),
    h(HoverCard, { trigger, children: "Details" })]) {
    const tree = renderRN(hosted ? h(PortalHost, { children: child }) : child);
    const button = tree.findAll(n => n.type === "Pressable")[0]!;
    const show = button.props.onLongPress ?? button.props.onPress;
    if (typeof show !== "function") throw new Error("Missing trigger");
    tree.act(() => show());
    assert.ok(tree.findAll(n => n.type === "Scroll").length);
    tree.unmount();
  }
}

const { Select, Combobox } = await import("../../packages/cordwain/src/kit-native/select");
const { CommandPalette } = await import("../../packages/cordwain/src/kit-native/palette");
for (const hosted of [false, true]) {
  const options = [{ label: "Berlin", value: "BER" }];
  for (const child of [h(Select<string>, { options, value: null, onChange() {} }),
    h(Combobox<string>, { options, value: null, onChange() {} }),
    h(CommandPalette, { open: true, onClose() {}, commands: [] })]) {
    const tree = renderRN(hosted ? h(PortalHost, { children: child }) : child);
    if (!tree.findAll(n => n.type === "Scroll").length) {
      const press = tree.findAll(n => n.type === "Pressable")[0]?.props.onPress;
      if (typeof press !== "function") throw new Error("Missing picker");
      tree.act(() => press());
    }
    assert.ok(tree.findAll(n => n.type === "Scroll").length);
    tree.unmount();
  }
}

const { Toaster, toast, closeToast } = await import("../../packages/cordwain/src/kit-native/toaster");
for (const hosted of [false, true]) {
  const children = [h(Toaster, { key: "t" }), h(Dialog, { key: "d", open: true, title: "Later", onClose() {} })];
  const tree = renderRN(hosted ? h(PortalHost, { children }) : h(View, { children }));
  tree.act(() => { toast("Notice", { duration: Infinity }); });
  const card = tree.findAll(n => n.props.accessibilityLabel === "Notice")[0]!;
  assert.equal(card.props.accessibilityRole, "status");
  const pan = card.props.onPan;
  if (typeof pan !== "function") throw new Error("Missing toast pan");
  tree.act(() => pan({ state: "ended", translationY: 72, velocityY: 0 }));
  assert.equal(tree.findAll(n => n.props.accessibilityLabel === "Notice").length, 0);
  tree.act(() => closeToast());
  tree.unmount();
}

import { checkFit } from "./dialog-fit";
function verifyFit(alert: boolean) {
  const props = { open: true, title: "Title", onClose() {} };
  const element = alert ? h(AlertDialog, { ...props, description: "Body", confirm: "Save", onConfirm() {} })
    : h(Dialog, { ...props, footer: "Save", narrow: "window" }, "Body");
  const tree = renderRN(element);
  checkFit(tree, true, alert);
  tree.unmount();
}
for (const alert of [false, true]) verifyFit(alert);
