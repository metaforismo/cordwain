import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType } from "./kit-utils";
import { actionCases } from "./kit-action-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { Toggle, PlusIcon } = kit;
actionCases((props, fire) => h(Toggle, { ...props, pressed: false, onChange: fire }, "Pin"), "button", "Pin", true);
test("selected icon toggle sends false and keeps the supplied name and size", () => {
  const values: boolean[] = [];
  const tree = render(h(Toggle, { label: "Pin", icon: h(PlusIcon), size: "lg", pressed: true, onChange: v => values.push(v) }));
  const n = one(tree, "button", "Pin");
  expect(n.props.accessibilityState).toMatchObject({ selected: true });
  expect(styleOf(n).width).toBe(50);
  press(tree, n);
  expect(values).toEqual([false]);
});
