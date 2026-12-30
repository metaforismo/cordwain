import "./kit-setup";
import { act, Fragment } from "react";
import { expect, test } from "bun:test";
import { byType, call, h, log, one, render, setup, textOf } from "./kit-utils";
import { AppState } from "./rn-mock";
const { Dialog, PortalHost, Toaster, toast, closeToast } = await import("../../packages/cordwain/src/kit-native");
setup();
for (const hosted of [false, true]) {
  const page = (open: boolean) => {
    const children = h(Fragment, {}, h(Toaster), h(Dialog, { title: "Later", open, onClose() {} }));
    return hosted ? h(PortalHost, { children }) : children;
  };
  test("new modal keeps three notices above it without repeating speech " + hosted, () => {
    const tree = render(page(false));
    tree.act(() => { for (const word of ["One","Two","Three","Four"]) toast(word, { duration: Infinity }); });
    expect(log.announced).toEqual(["Two","Three","Four"]);
    tree.update(page(true));
    const surface = hosted ? byType(tree, "Animated.View")[0]! : byType(tree, "Modal")[0]!;
    expect(textOf(surface)).toContain("Four");
    expect(textOf(surface)).not.toContain("One");
    expect(log.announced).toHaveLength(3);
    const card = one(tree, "status", "Four");
    const drag = card.props.responder as Record<string, (e: object, gesture: object) => void>;
    tree.act(() => drag.onPanResponderGrant!({ nativeEvent: {} }, {}));
    tree.act(() => drag.onPanResponderRelease!({}, { dy: 5, vy: 1.5 }));
    expect(tree.findAll(n => n.props.accessibilityLabel === "Four")).toHaveLength(0);
    tree.act(() => closeToast());
  });
  test("clock waits for both foreground and finger " + hosted, async () => {
    const tree = render(page(true));
    tree.act(() => { toast("Wait", { duration: 35 }); });
    tree.act(() => call(one(tree, "status", "Wait"), "onTouchStart"));
    tree.act(() => AppState.change("background"));
    tree.act(() => call(one(tree, "status", "Wait"), "onTouchEnd"));
    await act(async () => { await Bun.sleep(65); });
    expect(one(tree, "status", "Wait")).toBeDefined();
    tree.act(() => AppState.change("active"));
    await act(async () => { await Bun.sleep(70); });
    expect(tree.findAll(n => n.props.accessibilityLabel === "Wait")).toHaveLength(0);
  });
}

test("holding a toast pauses its clock and its action fires once", async () => {
  const tree = render(h(Toaster));
  let count = 0;
  tree.act(() => { toast("Saved", { duration: 35, action: { label: "Undo", run: () => count++ } }); });
  tree.act(() => call(one(tree, "status", "Saved"), "onTouchStart"));
  await act(async () => { await Bun.sleep(65); });
  tree.act(() => call(one(tree, "button", "Undo"), "onPress", { nativeEvent: {} }));
  expect(count).toBe(1);
  expect(tree.findAll(n => n.props.accessibilityLabel === "Saved")).toHaveLength(0);
});
