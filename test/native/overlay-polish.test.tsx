import "./kit-setup";
import { expect, test } from "bun:test";
import { byType, call, h, layout, one, press, render, setup, styleOf, textOf } from "./kit-utils";
const { Combobox, Menu, Button, Popover, ActionSheet, Dialog, AlertDialog, Toaster, toast, closeToast } = await import("../../packages/cordwain/src/kit-native");
setup();
test("search uses the trigger placeholder, clears and keeps the selected label leading", () => {
  const tree = render(h(Combobox<number>, { options: [{ value: 1, label: "Oslo", hint: "Norway" }],
    placeholder: "Find cities", value: 1, onChange() {}, empty: "Try again" }));
  press(tree, one(tree, "button"));
  const input = () => byType(tree, "TextInput")[0]!;
  expect(input().props.placeholder).toBe("Find cities");
  expect(styleOf(one(tree, "option", "Oslo")).minHeight).toBe(48);
  tree.act(() => call(input(), "onChangeText", "xyz"));
  expect(textOf(one(tree, "dialog"))).toContain("Nothing found for “xyz”Try again");
  press(tree, one(tree, "button", "Clear search"));
  expect(input().props.value).toBe("");
});
const trigger = (props: object) => h(Button, props, "Options");
test("menu reserves a leading check column and places icons last", () => {
  const tree = render(h(Menu, { open: true, trigger, items: [{ label: "Track", checked: false }, { label: "Delete", icon: h(Button, {}, "Icon"), danger: true }] }));
  expect(textOf(one(tree, "menuitem", "Delete"))).toBe("DeleteIcon");
  expect(one(tree, "menuitemcheckbox").children.length).toBe(2);
});
test("popover arrow follows the anchor within rounded corners and can be hidden", () => {
  for (const arrow of [true, false]) {
    const tree = render(h(Popover, { open: true, trigger, arrow, label: "Info", narrow: "window", children: "Note" }));
    layout(tree, one(tree, "dialog"), 280, 100);
    const tips = byType(tree, "View").filter(n => styleOf(n).width === 14 && styleOf(n).height === 7);
    expect(tips.length).toBe(Number(arrow));
    tree.unmount();
  }
});
test("action sheet uses full height rows for commands and cancellation", () => {
  const tree = render(h(ActionSheet, { title: "Changes", open: true, onClose() {}, items: [{ label: "Save" }] }));
  for (const name of ["Save", "Cancel"]) expect(styleOf(one(tree, "button", name)).minHeight).toBe(56);
});

import { checkFit } from "./dialog-fit";
function verifyFit(alert: boolean) {
  const props = { open: true, title: "Title", onClose() {} };
  const element = alert ? h(AlertDialog, { ...props, description: "Body", confirm: "Save", onConfirm() {} })
    : h(Dialog, { ...props, footer: "Save", narrow: "window" }, "Body");
  checkFit(render(element), false, alert);
}
for (const alert of [false, true]) test("exact dialog content and title inset " + alert, () => verifyFit(alert));
import { act } from "react";
test("expand the stack and keep errors until explicitly closed", async () => {
  const tree = render(h(Toaster));
  try {
    tree.act(() => {
      toast("Failure", { kind: "error", duration: 1 });
      for (const word of ["A","B","C"]) toast(word, { duration: Infinity });
    });
    press(tree, one(tree, "button", "Show all notifications"));
    await act(async () => { await Bun.sleep(30); });
    expect(one(tree, "alert", "Failure")).toBeDefined();
  } finally { tree.act(() => closeToast()); }
});
import { InterruptibleMotionValue, updateNativeEnv } from "../../packages/cordwain/src/native";
test("reduced motion fades sheets in 120ms", () => {
  updateNativeEnv({ reducedMotion: true });
  const original = InterruptibleMotionValue.prototype.to;
  const transitions: unknown[] = [];
  InterruptibleMotionValue.prototype.to = function (target, options) {
    transitions.push(options?.transition);
    return original.call(this, target, options);
  };
  try {
    const tree = render(h(Combobox<number>, { options: [], value: null, onChange() {} }));
    press(tree, one(tree, "button"));
    expect(transitions).toContain("opacity 120ms");
    expect(styleOf(one(tree, "dialog")).transform).toBeUndefined();
  } finally { InterruptibleMotionValue.prototype.to = original; }
});

test("returning notices only use their remaining time", async () => {
  const tree = render(h(Toaster, { limit: 1 }));
  const now = Date.now;
  try {
    tree.act(() => { toast("Earlier", { duration: 5000 }); });
    Date.now = () => now() + 4990;
    tree.act(() => { toast("Cover", { id: "cover", duration: Infinity }); });
    Date.now = now;
    tree.act(() => closeToast("cover"));
    await act(async () => { await Bun.sleep(75); });
    expect(tree.findAll(n => n.props.accessibilityLabel === "Earlier")).toHaveLength(0);
  } finally {
    Date.now = now;
    tree.act(() => closeToast());
  }
});
test("small pointers do not inherit panel padding", () => {
  const tree = render(h(Popover, { open: true, trigger, label: "Info", narrow: "window", children: "Note" }));
  layout(tree, one(tree, "dialog"), 280, 100);
  const diamond = byType(tree, "View").find(n => styleOf(n).width === Math.SQRT2 * 7)!;
  expect(styleOf(diamond).paddingTop).toBe(0);
  expect(styleOf(diamond).paddingBottom).toBe(0);
});
test("large text can use available menu width", () => {
  updateNativeEnv({ width: 390, fontScale: 2 });
  const tree = render(h(Menu, { open: true, trigger, items: [{ label: "Reiseverbindung kopieren" }] }));
  expect(styleOf(one(tree, "menu")).width).toBeGreaterThan(320);
});
