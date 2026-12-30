import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, all, layout, byType, textOf } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { actionCases } from "./kit-action-cases";
import { gesture } from "./kit-gesture";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { Checkbox } = kit;
actionCases((p, fire) => h(Checkbox, { ...p, checked: false, onChange: fire }, "Save"), "checkbox", "Save", true);
for (const checked of [true,false,"mixed"] as const) {
  test("announces " + checked, () => expect(one(render(h(Checkbox, { checked, onChange() {} }, "Save")), "checkbox").props.accessibilityState).toMatchObject({ checked }));
}
test("mixed press selects", () => {
  const values: boolean[] = [];
  const tree = render(h(Checkbox, { checked: true, mixed: true, onChange: v => values.push(v) }, "Save"));
  press(tree, one(tree,"checkbox"));
  expect(values).toEqual([true]);
});
test("label and hint belong to the same press target", () => {
  const tree = render(h(Checkbox, { checked: false, hint: "For later", onChange() {} }, "Save"));
  expect(textOf(one(tree,"checkbox"))).toBe("SaveFor later");
});
