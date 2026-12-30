import "./kit-setup";
import { test, expect } from "bun:test";
import { byType, call, h, layout, one, press, render, setup, styleOf, textOf } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const { Menu, Button, ContextMenu, Tooltip, HoverCard, Popover, PortalHost } = await import("../../packages/cordwain/src/kit-native");
setup();
for (const hosted of [false, true]) {
  const wrap = (children: React.ReactElement) => hosted ? h(PortalHost, { children }) : children;
  const trigger = (props: object) => h(Button, props, "Trip");
  test("menu measures, opens a submenu and picks once " + hosted, () => {
    updateNativeEnv({ width: 360, height: 640, rtl: true, fontScale: 2, scheme: "dark" });
    let count = 0;
    const tree = render(wrap(h(Menu, { trigger, items: [{ label: "More", items: [{ label: "Save", onSelect: () => count++ }] }] })));
    press(tree, one(tree, "button"));
    expect(styleOf(one(tree, "menu")).opacity).toBe(0);
    layout(tree, one(tree, "menu"), 280, 100);
    expect(styleOf(one(tree, "menu")).opacity).toBe(1);
    expect(styleOf(one(tree, "menuitem")).minHeight).toBe(44);
    press(tree, one(tree, "menuitem"));
    expect(textOf(one(tree, "menu"))).toContain("Back");
    press(tree, one(tree, "menuitem", "Save"));
    expect(count).toBe(1);
  });
  test("slide onto a context action and release " + hosted, () => {
    let count = 0;
    const tree = render(wrap(h(ContextMenu, { children: trigger, label: "Trip", items: [{ label: "Share", onSelect: () => count++ }] })));
    const button = one(tree, "button");
    tree.act(() => call(button, "onLongPress"));
    layout(tree, one(tree, "menu"), 280, 80);
    layout(tree, one(tree, "menuitem"), 260, 48);
    const touch = { nativeEvent: { pageX: 24, pageY: 32 } };
    tree.act(() => call(button, "onTouchMove", touch));
    tree.act(() => call(button, "onTouchEnd", touch));
    expect(count).toBe(1);
  });
  test("hints and cards " + hosted, () => {
    updateNativeEnv({ width: 800, height: 900 });
    for (const element of [h(Tooltip, { children: trigger, text: "Help" }), h(HoverCard, { trigger, children: "Help" }),
      h(Popover, { label: "Details", trigger, children: "Help" })]) {
      const tree = render(wrap(element));
      const button = one(tree, "button");
      if (button.props.onLongPress) tree.act(() => call(button, "onLongPress"));
      else press(tree, button);
      expect(byType(tree, "Text").some(n => textOf(n) === "Help")).toBe(true);
      tree.unmount();
    }
  });
}
