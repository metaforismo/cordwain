import "./kit-setup";
import { expect, test } from "bun:test";
import { createContext, useContext, useRef } from "react";
import { byType, call, h, layout, log, render, setup, textOf } from "./kit-utils";
import { Text, View, back, typing } from "./rn-mock";
import { getAnimated, registerAnimated } from "../../packages/cordwain/src/native/motion";
const { PortalHost, carryThroughPortals } = await import("../../packages/cordwain/src/kit-native/portal");
const { useOverlay } = await import("../../packages/cordwain/src/kit-native/overlay");
setup();

const Name = carryThroughPortals(createContext("none"));
const Local = createContext("none");
function Title() {
  return h(Text, { testID: "context" }, useContext(Name), "/", useContext(Local));
}
function Sample({ id, open, close, dismissable = true }: { id: string; open: boolean; close(): void; dismissable?: boolean }) {
  const trigger = useRef(null);
  const layer = useOverlay({ open, onClose: close, trigger, dismissable });
  return h(View, {}, h(View, { ref: trigger, testID: id+"-trigger" }),
    layer.draw(h(View, { testID: id, ref: layer.title }, h(Title))));
}

for (const portal of [false, true]) {
  const route = portal ? "portal" : "modal";
  const page = (open: boolean, close = () => {}, second?: () => void, dismissable = true) => {
    const body = h(Name.Provider, { value: "kept" }, h(Local.Provider, { value: "local" },
      h(Sample, { id: "first", open, close, dismissable }),
      second && h(Sample, { id: "second", open: true, close: second })));
    return portal ? h(PortalHost, {}, body) : body;
  };
  test(route+" preserves context and hides the app", () => {
    const start = performance.now();
    const tree = render(page(true));
    console.log(route, "test render ms", performance.now() - start);
    expect(byType(tree, "Modal")).toHaveLength(portal ? 0 : 1);
    expect(textOf(tree.findByTestID("context"))).toBe(portal ? "kept/none" : "kept/local");
    expect(tree.findAll(n => n.props.accessibilityViewIsModal === true).length).toBeGreaterThan(0);
    if (portal) expect(tree.findAll(n => n.props.importantForAccessibility === "no-hide-descendants")).toHaveLength(1);
    else expect(byType(tree, "Modal")[0]!.props.statusBarTranslucent).toBe(true);
  });
  test(route+" escape and back only dismiss the top once", () => {
    const closed: string[] = [];
    const first = () => { closed.push("first"); };
    const tree = render(page(true, first, () => { closed.push("second"); }));
    const layers = tree.findAll(n => !!n.props.onAccessibilityEscape);
    tree.act(() => {
      call(layers[0]!, "onAccessibilityEscape");
      if (portal) back.press();
      else call(byType(tree,"Modal")[1]!, "onRequestClose");
      call(layers[1]!, "onAccessibilityEscape");
    });
    expect(closed).toEqual(["second"]);
    tree.update(page(true, first));
    tree.act(() => call(tree.findAll(n => !!n.props.onAccessibilityEscape)[0]!, "onAccessibilityEscape"));
    expect(closed).toEqual(["second", "first"]);
    tree.unmount();
    expect(back.press()).toBe(false);
  });
  test(route+" typing and accessibility focus return after exit", () => {
    let count = 0;
    typing.current = { focus() { count++; } };
    const tree = render(page(true));
    expect(log.dismissed).toBe(1);
    layout(tree, tree.findAll(n => !!n.props.onAccessibilityEscape)[0]!, 320);
    expect(log.events).toHaveLength(1);
    const title = log.events[0]!.host;
    tree.update(page(false));
    expect(count).toBe(1);
    expect(log.events).toHaveLength(2);
    expect(log.events[1]!.host).not.toBe(title);
  });
  test(route+" drags and non-dismissable taps stay open", () => {
    let calls = 0;
    const close = () => { calls++; };
    const tree = render(page(true, close));
    const tap = (distance: number) => tree.act(() => {
      const area = byType(tree, "Pressable")[0]!;
      const at = (pageX: number) => ({ nativeEvent: { pageX, pageY: 4 } });
      call(area, "onTouchStart", at(0));
      call(area, "onTouchMove", at(distance));
      call(area, "onPress", at(0));
    });
    tap(28);
    tree.update(page(true, close, undefined, false));
    tap(0);
    expect(calls).toBe(0);
    tree.update(page(true, close));
    tap(1);
    expect(calls).toBe(1);
  });
  test(route+" interrupted exits and unmounts discard old completions", () => {
    const original = getAnimated();
    const finish: (() => void)[] = [];
    registerAnimated({ ...original, spring: () => ({
      start(done) { finish.push(() => done?.({ finished: true })); }, stop() {},
    }) });
    try {
      const tree = render(page(true));
      tree.update(page(false));
      expect(tree.findByTestID("first")).toBeTruthy();
      tree.update(page(true));
      tree.act(() => finish.splice(0).forEach(f => f()));
      expect(tree.findByTestID("first")).toBeTruthy();
      tree.update(page(false));
      tree.act(() => finish.splice(0).forEach(f => f()));
      expect(tree.findAll(n => n.props.testID === "first")).toHaveLength(0);
      tree.update(page(true));
      tree.unmount();
      finish.forEach(f => f());
      expect(back.press()).toBe(false);
    } finally { registerAnimated(original); }
  });
}

test("Welt supplies a local portal root or uses the existing one", () => {
  const result = Bun.spawnSync([process.execPath, import.meta.dir + "/overlay-welt.ts"]);
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
});
