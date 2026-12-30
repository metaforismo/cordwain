import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType } from "./kit-utils";
import { actionCases } from "./kit-action-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { Toolbar, Button } = kit;
actionCases((props, fire) => h(Toolbar, { label: "Tools", children: h(Button, { ...props, onClick: fire }, "Add") }), "button", "Add", expect.objectContaining({ type: "click" }));
test("toolbar names a wrapping row and preserves child selection", () => {
  const tree = render(h(Toolbar, { label: "Tools", style: { margin: 3 }, children: h(Button, { pressed: true }, "Pin") }));
  expect(styleOf(one(tree, "toolbar", "Tools"))).toMatchObject({ margin: 3, flexWrap: "wrap", columnGap: 4, paddingTop: 4, borderRadius: 15 });
  expect(one(tree, "button", "Pin").props.accessibilityState).toMatchObject({ selected: true });
});
