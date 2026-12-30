import { expect, test } from "bun:test";
import type { ReactElement } from "react";
import { byType, call, render, styleOf, type RenderedRNTree } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";

export const host = (tree: RenderedRNTree) => byType(tree, "TextInput")[0]!;
export const focus = (tree: RenderedRNTree) => tree.act(() => void call(host(tree), "onFocus"));

export function inputCases(make: (p: { value: string; onChange: (v: string) => void; disabled?: boolean; busy?: boolean }) => ReactElement) {
  function sample(extra = {}) {
    const changes: string[] = [];
    const tree = render(make({ value: "12", onChange: v => changes.push(v), ...extra }));
    return { tree, changes, edit: () => tree.act(() => void call(host(tree),"onChangeText","123")) };
  }
  test("filled value", () => expect(host(sample().tree).props.value).toBe("12"));
  test("one edit", () => { const s = sample(); s.edit(); expect(s.changes).toEqual(["123"]); });
  for (const state of ["disabled","busy"]) test(state + " ignores edits", () => {
    const s = sample({ [state]: true }); s.edit(); expect(s.changes).toEqual([]);
  });
  test("busy is announced", () => expect(host(sample({busy:true}).tree).props.accessibilityState).toMatchObject({busy:true}));
  test("dark ink differs", () => {
    const { tree } = sample();
    const ink = () => styleOf(host(tree)).color;
    const before = ink();
    tree.act(() => void updateNativeEnv({scheme:"dark"}));
    expect(ink()).not.toBe(before);
  });
  test("rtl, reduced motion and 200 percent", () => {
    updateNativeEnv({rtl:true,reducedMotion:true,fontScale:2});
    const {tree} = sample();
    expect(styleOf(host(tree)).minHeight).toBeGreaterThanOrEqual(88);
    focus(tree);
    expect(() => tree.unmount()).not.toThrow();
  });
}
