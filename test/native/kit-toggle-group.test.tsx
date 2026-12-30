import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType } from "./kit-utils";
import { actionCases } from "./kit-action-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { ToggleGroup, PlusIcon } = kit;
const options = [{ label: "Bold", value: "b" }, { label: "Italic", value: "i", icon: h(PlusIcon) }, { label: "Locked", value: "l", disabled: true }];
actionCases((props, fire) => h(ToggleGroup, { ...props, label: "Format", options, value: null, onChange: fire }), "button", "Bold", "b");
test("many preserves option order, removes selected and ignores disabled items", () => {
  const values: unknown[] = [];
  const tree = render(h(ToggleGroup, { many: true, label: "Format", size: "sm", style: { margin: 3 }, options, value: ["i"], onChange: v => values.push(v) }));
  expect(styleOf(one(tree, "group", "Format"))).toMatchObject({ margin: 3, borderRadius: 9 });
  expect(one(tree, "button", "Italic").props.accessibilityState).toMatchObject({ selected: true });
  for (const label of ["Bold","Italic","Locked"]) press(tree, one(tree,"button",label));
  expect(values).toEqual([["b","i"], []]);
});
test("single can clear the value", () => {
  const values: unknown[] = [];
  const tree = render(h(ToggleGroup, { label: "Format", options, value: "b", onChange: v => values.push(v) }));
  press(tree, one(tree, "button", "Bold"));
  expect(values).toEqual([null]);
});
const group = (disabled = false) => render(h(ToggleGroup, { label: "Format", options, disabled, value: null, onChange() {} }));
test("outer height includes the two borders", () => expect(styleOf(one(group(), "group")).minHeight).toBe(44));
test("cell fits between the borders", () => expect(styleOf(one(group(), "button", "Bold")).minHeight).toBe(42));
test("cell target includes the borders", () => expect(one(group(), "button", "Bold").props.hitSlop).toEqual({ top: 1, bottom: 1 }));
