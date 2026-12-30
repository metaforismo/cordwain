import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, byType } from "./kit-utils";
import { actionCases } from "./kit-action-cases";
const { Button, PlusIcon } = await import("../../packages/cordwain/src/kit-native");
setup();
actionCases((props, fire) => h(Button, { ...props, onClick: fire }, "Send"), "button", "Send", expect.objectContaining({ type: "click" }));
test("state, ref, identifiers, icons, sizes, variants and custom style", () => {
  const ref = { current: null };
  for (const [size, minHeight] of [["sm", 36], ["md", 44], ["lg", 50]] as const) {
    for (const variant of ["primary", "secondary", "quiet", "danger"] as const) {
      const tree = render(h(Button, { ref, id: "send", "aria-label": "Send", pressed: true, variant, size, icon: h(PlusIcon), iconEnd: h(PlusIcon), style: { margin: 3 } }, "Go"));
      const n = one(tree, "button", "Send");
      expect(ref.current).toBeTruthy();
      expect(n.props.id).toBe("send");
      expect(n.props.accessibilityState).toMatchObject({ selected: true });
      expect(styleOf(n)).toMatchObject({ minHeight, margin: 3 });
      expect(byType(tree, "View").length).toBeGreaterThanOrEqual(2);
    }
  }
});
test("primary crease and secondary lip lift off on press", () => {
  for (const variant of ["primary", "secondary"] as const) {
    const n = one(render(h(Button, { variant }, "Send")), "button");
    expect((styleOf(n).boxShadow as object[]).length).toBeGreaterThanOrEqual(variant === "primary" ? 2 : 1);
    expect(styleOf(n, true).transform).toEqual([{ translateY: 1 }, { scale: 0.985 }]);
    expect(styleOf(n, true).boxShadow).toBeUndefined();
  }
});
