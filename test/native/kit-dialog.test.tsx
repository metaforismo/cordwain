import "./kit-setup";
import { test, expect } from "bun:test";
import { byType, call, h, layout, log, one, press, render, setup, styleOf, textOf } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const { Dialog, AlertDialog, ActionSheet, PortalHost } = await import("../../packages/cordwain/src/kit-native");
setup();

for (const hosted of [false, true]) {
  const wrap = (children: React.ReactElement) => hosted ? h(PortalHost, { children }) : children;
  test("dialog measures before showing and adapts, hosted=" + hosted, () => {
    updateNativeEnv({ width: 390, height: 800, reducedMotion: true });
    const tree = render(wrap(h(Dialog, { open: true, title: "Train", onClose() {} }, "Platform")));
    const panel = () => styleOf(one(tree, "dialog"));
    expect(panel().opacity).toBe(0);
    const measure = (height: number) => tree.act(() => call(byType(tree, "ScrollView")[0]!, "onContentSizeChange", 366, height));
    measure(220);
    expect(panel().bottom).toBe(290);
    expect(panel().width).toBe(366);
    // The close sign is level with the first line of the title: 20 + 26 / 2.
    const close = styleOf(one(tree, "button", "Close"));
    expect(20 + Number(close.marginTop) + Number(close.minHeight) / 2).toBe(33);
    measure(480);
    expect(panel().bottom).toBe(0);
    tree.act(() => updateNativeEnv({ width: 820, scheme: "dark", rtl: true, fontScale: 2 }));
    expect(panel().width).toBe(480);
    expect(panel().bottom).toBe(160);
  });
  test("alert keeps outside taps out and focuses cancel, hosted=" + hosted, () => {
    let count = 0;
    const tree = render(wrap(h(AlertDialog, { open: true, title: "Cancel train?", description: "All tickets expire.",
      danger: true, onClose: () => count++, onConfirm() {}, confirm: "Delete" })));
    expect(textOf(one(tree, "alertdialog"))).toContain("CancelDelete");
    const backdrop = byType(tree, "Pressable")[0]!;
    tree.act(() => call(backdrop, "onTouchStart", { nativeEvent: { pageX: 1, pageY: 2 } }));
    press(tree, backdrop);
    expect(count).toBe(0);
    layout(tree, byType(tree, "Animated.View")[0]!, 390, 800);
    expect(log.events).toHaveLength(1);
    expect(styleOf(one(tree, "button", "Delete")).backgroundColor).not.toBe(styleOf(one(tree, "button", "Cancel")).backgroundColor);
    press(tree, one(tree, "button", "Cancel"));
    expect(count).toBe(1);
  });
  test("action sheet separates cancel from choices, hosted=" + hosted, () => {
    const calls: string[] = [];
    const tree = render(wrap(h(ActionSheet, { open: true, onClose: () => calls.push("close"), title: "Trip",
      items: [{ label: "Save", onSelect: () => calls.push("save") }] })));
    press(tree, one(tree, "button", "Save"));
    expect(calls).toEqual(["save", "close"]);
    expect(one(tree, "button", "Cancel")).toBeDefined();
  });
}

const { Input } = await import("../../packages/cordwain/src/kit-native");
for (const hosted of [false, true]) test("a nested input requests a sheet, hosted=" + hosted, () => {
  updateNativeEnv({ width: 390, height: 800, reducedMotion: true });
  const Field = () => h(Input, { value: "Berlin", onChange() {} });
  const dialog = h(Dialog, { open: true, title: "City", onClose() {} }, h(Field));
  const tree = render(hosted ? h(PortalHost, { children: dialog }) : dialog);
  tree.act(() => call(byType(tree, "ScrollView")[0]!, "onContentSizeChange", 390, 220));
  expect(styleOf(one(tree, "dialog")).bottom).toBe(0);
});
