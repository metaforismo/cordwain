import "./kit-setup";
import { test, expect } from "bun:test";
import { byType, call, h, layout, log, one, render, setup, styleOf, textOf } from "./kit-utils";
import { back, Keyboard } from "./rn-mock";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const { Sheet, PortalHost } = await import("../../packages/cordwain/src/kit-native");
setup();

for (const portal of [false, true]) {
  const name = portal ? "portal" : "modal";
  const page = (props: Partial<import("../../packages/cordwain/src/kit-native/dialog").SheetProps>) => {
    const sheet = h(Sheet, { open: true, onClose() {}, title: "Departure", stops: [240, 480], ...props });
    return portal ? h(PortalHost, { children: sheet }) : sheet;
  };
  test(name+" raises before scrolling, reverses and projects release", () => {
    updateNativeEnv({ reducedMotion: true });
    const changes: number[] = [];
    let closed = 0;
    const tree = render(page({ onAt: i => changes.push(i), onClose: () => closed++ }));
    const panel = () => one(tree, "dialog");
    const list = byType(tree, "ScrollView")[0]!;
    layout(tree, list, 390, 220);
    tree.act(() => call(list, "onContentSizeChange", 390, 900));
    const handlers = panel().props.responder as Record<string, (e: object, gesture: object) => void>;
    const drag = (what: string, dy = 0, vy = 0) => tree.act(() => handlers["onPanResponder"+what]!({ nativeEvent: {} }, { dy, vy, dx: 0, vx: 0 }));
    drag("Grant");
    drag("Move", -300);
    expect(styleOf(panel()).height).toBe(480);
    expect(log.scrolls.at(-1)).toBe(60);
    drag("Move", -70);
    expect(log.scrolls.at(-1)).toBe(0);
    expect(styleOf(panel()).height).toBe(310);
    drag("Release", -70, -2);
    expect(changes).toEqual([1]);
    drag("Grant");
    drag("Move", 430);
    drag("Terminate");
    expect(closed).toBe(0);
    drag("Grant");
    drag("Move", 210);
    drag("Release", 210, 2);
    expect(closed).toBe(1);
  });
  test(name+" measures fit before showing, lifts above keyboard and adapts to rotation", () => {
    const tree = render(page({ stops: ["fit"], description: "Track four", children: "Train", footer: "Save" }));
    const panel = () => one(tree, "dialog");
    expect(styleOf(panel()).opacity).toBe(0);
    const list = byType(tree, "ScrollView")[0]!;
    tree.act(() => call(list, "onContentSizeChange", 390, 310));
    expect(styleOf(panel()).height).toBe(310);
    expect(textOf(panel())).toContain("Track fourTrainSave");
    expect(textOf(one(tree,"heading"))).toBe("Departure");
    const light = styleOf(panel()).backgroundColor;
    tree.act(() => updateNativeEnv({ width: 900, height: 800, scheme: "dark", fontScale: 2 }));
    expect(styleOf(panel()).width).toBe(640);
    expect(styleOf(panel()).backgroundColor).not.toBe(light);
    tree.act(() => Keyboard.listeners.get("keyboardWillShow")!({ endCoordinates: { height: 320 } }));
    expect(Number(styleOf(panel()).bottom)).toBeGreaterThanOrEqual(320);
    tree.act(() => Keyboard.listeners.get("keyboardWillHide")!({ endCoordinates: { height: 0 } }));
    expect(Number(styleOf(panel()).bottom)).toBeLessThan(320);
    tree.update(page({ side: "start", width: 300, modal: false }));
    tree.act(() => updateNativeEnv({ rtl: true }));
    expect(styleOf(panel()).start).toBe(0);
    expect(styleOf(panel()).width).toBe(300);
    expect(tree.findAll(n => n.props.accessibilityViewIsModal)).toHaveLength(0);
    tree.update(page({open:false}));
    expect(byType(tree, "ScrollView")).toHaveLength(0);
  });
  test(name+" nested sheets step back and close in order", () => {
    const calls: string[] = [];
    const outer = { onClose: () => calls.push("outer") };
    const tree = render(page(outer));
    tree.update(page({ ...outer, children: h(Sheet, { title:"Inner", open:true, stops:[320], onClose: () => calls.push("inner") }) }));
    const panels = tree.findAll(n => n.props.role === "dialog");
    expect(styleOf(panels[0]!).transform).toContainEqual({ scale: 0.96 });
    const dismiss = () => tree.act(() => { if (portal) back.press(); else call(byType(tree,"Modal").at(-1)!, "onRequestClose"); });
    dismiss();
    expect(calls).toEqual(["inner"]);
    tree.update(page(outer));
    dismiss();
    expect(calls).toEqual(["inner","outer"]);
  });
}

for (const portal of [false,true]) {
  test((portal ? "portal" : "modal")+" catches a moving sheet and cancels on another finger", () => {
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    const request = globalThis.requestAnimationFrame;
    const cancel = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
    globalThis.cancelAnimationFrame = key => { frames.delete(key); };
    try {
      const sheet = h(Sheet, { title:"Route", open:true, stops:[320], onClose() { throw new Error("cancelled"); } });
      const tree = render(portal ? h(PortalHost, { children: sheet }) : sheet);
      tree.act(() => { for (const [key, frame] of [...frames]) { frames.delete(key); frame(100); } });
      const panel = () => one(tree,"dialog");
      const sampled = Number(styleOf(panel()).height);
      expect(sampled).toBeGreaterThan(0);
      expect(sampled).toBeLessThan(320);
      const handlers = panel().props.responder as Record<string, (e: object, gesture: object) => void>;
      tree.act(() => handlers.onPanResponderGrant!({ nativeEvent:{} }, {}));
      tree.act(() => handlers.onPanResponderMove!({}, { dy:-10, numberActiveTouches:1 }));
      expect(styleOf(panel()).height).toBeCloseTo(sampled + 10);
      tree.act(() => handlers.onPanResponderMove!({}, { dy:200, numberActiveTouches:2 }));
      tree.act(() => handlers.onPanResponderRelease!({}, { dy:200, vy:2 }));
      tree.unmount();
      expect(frames.size).toBe(0);
    } finally {
      globalThis.requestAnimationFrame = request;
      globalThis.cancelAnimationFrame = cancel;
    }
  });
}

test("nested modals opened in one render give Back to the child", () => {
  const calls: string[] = [];
  const tree = render(h(Sheet, { open:true, title:"Trip", stops:[480], onClose: () => calls.push("outer") },
    h(Sheet, { open:true, title:"Time", stops:[240], onClose: () => calls.push("inner") })));
  tree.act(() => call(byType(tree, "Modal").at(-1)!, "onRequestClose"));
  expect(calls).toEqual(["inner"]);
});

for (const portal of [false, true]) {
  test((portal ? "portal" : "modal")+" controlled stops, focused field and keyboard return", async () => {
    const { Input } = await import("../../packages/cordwain/src/kit-native");
    updateNativeEnv({ height: 800, reducedMotion: true });
    const page = (at: number) => {
      const field = h(Input, { accessibilityLabel:"Station", value:"", onChange() {} });
      const sheet = h(Sheet, { open:true, title:"Route", stops:[240, 0.75], at, onClose() {} }, field);
      return portal ? h(PortalHost, { children:sheet }) : sheet;
    };
    const tree = render(page(0));
    const height = () => styleOf(one(tree,"dialog")).height;
    expect(height()).toBe(240);
    tree.update(page(1));
    expect(height()).toBe(552);
    log.positions.set("Station", [20, 700]);
    tree.act(() => call(byType(tree, "TextInput")[0]!, "onFocus"));
    tree.act(() => Keyboard.listeners.get("keyboardWillShow")!({ endCoordinates:{ height:300 } }));
    expect(height()).toBe(375);
    expect(log.scrolls.at(-1)).toBe(256);
    tree.act(() => Keyboard.listeners.get("keyboardWillHide")!({ endCoordinates:{ height:0 } }));
    expect(height()).toBe(552);
  });
}

import { checkSheetLayout } from "./sheet-layout";
for (const portal of [false, true]) for (const large of [false, true]) {
  test((portal ? "portal" : "modal") + (large ? " scrolls oversized actions" : " pins actions at half height"), () => {
    updateNativeEnv({ reducedMotion: true, fontScale: large ? 2 : 1 });
    const sheet = h(Sheet, { open: true, title: "Departure", stops: [320], footer: "Save", onClose() {} }, "Train");
    checkSheetLayout(render(portal ? h(PortalHost, { children: sheet }) : sheet), false, large);
  });
}

import { useState } from "react";
const { TextInput } = await import("../../packages/cordwain/src/kit-native/platform");
function FooterField() {
  const [value, write] = useState("");
  const [focused, focus] = useState(false);
  return h(TextInput, { value, onChangeText: write, onFocus: () => focus(true), onBlur: () => focus(false),
    testID: focused ? "focused" : "blurred" });
}
for (const portal of [false, true]) test("footer field survives both threshold crossings, hosted=" + portal, () => {
  const sheet = h(Sheet, { open: true, title: "Departure", stops: [320], footer: h(FooterField), onClose() {} }, "Train");
  const tree = render(portal ? h(PortalHost, { children: sheet }) : sheet);
  const input = () => byType(tree, "TextInput")[0]!;
  tree.act(() => { call(input(), "onFocus"); call(input(), "onChangeText", "Berlin"); });
  const measure = (label: string, height: number) => layout(tree,
    tree.findAll(n => n.type === "View" && textOf(n) === label && typeof n.props.onLayout === "function").at(-1)!, 390, height);
  measure("Departure", 90);
  for (const height of [70, 71, 70]) {
    measure("", height);
    expect(input().props.value).toBe("Berlin");
    expect(input().props.testID).toBe("focused");
  }
});
