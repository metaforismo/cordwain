import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType } from "./kit-utils";
import { actionCases } from "./kit-action-cases";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { IconButton, PlusIcon } = kit;
actionCases((props, fire) => h(IconButton, { ...props, label: "Add", onClick: fire, children: h(PlusIcon) }), "button", "Add", expect.objectContaining({ type: "click" }));
test("label, shortcut, icon, variant, pressed state and size", () => {
  const tree = render(h(IconButton, { label: "Add", shortcut: "Mod K", variant: "primary", size: "lg", pressed: true, children: h(PlusIcon) }));
  const n = one(tree, "button", "Add");
  expect(n.props.accessibilityHint).toBe("Mod K");
  expect(n.props.accessibilityState).toMatchObject({ selected: true });
  expect(styleOf(n)).toMatchObject({ width: 50, minHeight: 50 });
  expect(styleOf(n).boxShadow).toBeTruthy();
  expect(byType(tree, "View").length).toBeGreaterThan(0);
});
for (const [fontScale, side, width] of [[1,16,44],[1.5,24,46],[3,32,54]] as const) {
  test("icon and face at scale " + fontScale, () => {
    updateNativeEnv({ fontScale });
    const tree = render(h(IconButton, { label: "Add", children: h(PlusIcon, { testID: "plus" }) }));
    expect(styleOf(tree.findByTestID("plus"))).toMatchObject({ width: side, height: side });
    expect(styleOf(one(tree, "button")).width).toBe(width);
    expect(styleOf(byType(tree, "View")[1]!).height).toBe(1.5 * side / 16);
  });
}
test("custom icon size leaves eleven points on both sides", () => {
  const tree = render(h(IconButton, { label: "Add", children: h(PlusIcon, { size: 32 }) }));
  expect(styleOf(one(tree,"button"))).toMatchObject({ width: 54, minHeight: 54 });
});
