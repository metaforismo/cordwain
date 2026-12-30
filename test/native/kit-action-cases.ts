import { test, expect } from "bun:test";
import type { ReactElement } from "react";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { render, one, press, styleOf, nameOf, type RNTreeNode } from "./kit-utils";

export function actionCases(make: (props: { disabled?: boolean; busy?: boolean }, fire: (value: unknown) => void) => ReactElement,
  role: string, label: string, expected: unknown) {
  function sample(props = {}) {
    const calls: unknown[] = [];
    const tree = render(make(props, value => calls.push(value)));
    const node = () => one(tree, role, label);
    return { tree, calls, node };
  }
  test("renders its label", () => expect(nameOf(sample().node())).toBe(label));
  test("one press sends one event or value", () => {
    const { tree, node, calls } = sample();
    press(tree, node());
    expect(calls).toEqual([expected]);
  });
  test("disabled blocks a press", () => {
    const { tree, node, calls } = sample({ disabled: true });
    press(tree, node());
    expect(calls).toEqual([]);
    expect(node().props.accessibilityState).toMatchObject({ disabled: true });
  });
  test("busy is spoken and blocks a press", () => {
    const { tree, node, calls } = sample({ busy: true });
    press(tree, node());
    expect(calls).toEqual([]);
    expect(node().props.accessibilityState).toMatchObject({ busy: true });
  });
  test("light and dark tokens change the face or ink", () => {
    const { tree, node } = sample();
    const colours = (n: RNTreeNode): unknown[] => [styleOf(n).backgroundColor, styleOf(n).color, ...n.children.flatMap(c => typeof c === "string" ? [] : colours(c))];
    const light = colours(node());
    tree.act(() => void updateNativeEnv({ scheme: "dark" }));
    expect(colours(node())).not.toEqual(light);
  });
  test("rtl uses the opposite direction", () => {
    updateNativeEnv({ rtl: true });
    expect(styleOf(sample().node()).direction).toBe("rtl");
  });
  test("text can grow at 200 percent", () => {
    const { tree, node } = sample();
    const before = Number(styleOf(node()).minHeight);
    tree.act(() => void updateNativeEnv({ fontScale: 2 }));
    expect(styleOf(node()).height).toBeUndefined();
    expect(styleOf(node()).minHeight).toBe(before * 2);
  });
  test("reduced motion prevents travel", () => {
    updateNativeEnv({ reducedMotion: true });
    const n = sample().node();
    expect(styleOf(n, true).transform).toEqual(styleOf(n).transform);
  });
  test("unmount while pressed", () => {
    const { tree, node } = sample();
    styleOf(node(), true);
    expect(() => tree.unmount()).not.toThrow();
  });
  test("touch target is at least 44 points on both axes", () => {
    const n = sample().node();
    const hit = n.props.hitSlop as { top?: number; bottom?: number } | undefined;
    expect(Number(styleOf(n).minHeight) + (hit?.top ?? 0) + (hit?.bottom ?? 0)).toBeGreaterThanOrEqual(44);
    expect(Number(styleOf(n).minWidth)).toBeGreaterThanOrEqual(44);
  });
}
