import "./kit-setup";
import { act } from "react";
import { expect, test } from "bun:test";
import { byType, call, h, one, press, render, setup, textOf } from "./kit-utils";
const { Select, Combobox, CommandPalette, PortalHost } = await import("../../packages/cordwain/src/kit-native");
setup();
const options = Array.from({ length: 40 }, (_, value) => ({ value, label: "City " + value }));
for (const hosted of [false, true]) {
  const wrap = (children: React.ReactElement) => hosted ? h(PortalHost, { children }) : children;
  for (const n of [0, 7, 8, 15, 40]) test("select " + n + " hosted " + hosted, () => {
    const tree = render(wrap(h(Select<number>, { options: options.slice(0, n), value: null, onChange() {} })));
    press(tree, one(tree, "button"));
    expect(one(tree, n <= 7 ? "menu" : "dialog")).toBeDefined();
    expect(byType(tree, "TextInput").length).toBe(n >= 15 ? 1 : 0);
  });
  test("late answers cannot overwrite the newest query " + hosted, async () => {
    const resolve = new Map<string, (items: typeof options) => void>();
    const tree = render(wrap(h(Combobox<number>, { value: null, onChange() {},
      options: (query: string) => new Promise<typeof options>(done => resolve.set(query, done)) })));
    press(tree, one(tree, "button"));
    tree.act(() => call(byType(tree, "TextInput")[0]!, "onChangeText", "new"));
    await act(async () => { resolve.get("new")!(options.slice(2, 3)); });
    await act(async () => { resolve.get("")!(options.slice(1, 2)); });
    expect(textOf(one(tree, "dialog"))).toContain("City 2");
    expect(textOf(one(tree, "dialog"))).not.toContain("City 1");
  });
  test("keyboard moves then runs " + hosted, () => {
    const hits: number[] = [];
    const tree = render(wrap(h(CommandPalette, { open: true, onClose() {}, commands: options.slice(0, 3).map(o =>
      ({ id: String(o.value), label: o.label, run: () => { hits.push(o.value); } })) })));
    const input = () => byType(tree, "TextInput")[0]!;
    tree.act(() => call(input(), "onKeyPress", { nativeEvent: { key: "ArrowDown" } }));
    tree.act(() => call(input(), "onSubmitEditing"));
    expect(hits).toEqual([1]);
  });
}

import { layout, log } from "./kit-utils";
test("scroll a selected option into the first viewport", () => {
  const tree = render(h(Select<number>, { options, value: 39, onChange() {} }));
  press(tree, one(tree, "button"));
  layout(tree, one(tree, "option", "City 39"), 300, 44, 0, 1700);
  expect(log.scrolls.at(-1)).toBeGreaterThan(1200);
});

for (const hosted of [false, true]) test("multiple selection keeps the list open and skips disabled rows " + hosted, () => {
  const calls: (readonly number[])[] = [];
  const choices = options.slice(0, 8).map(o => ({ ...o, disabled: o.value === 2 }));
  const select = h(Select<number>, { options: choices, many: true, value: [1], onChange: values => calls.push(values) });
  const tree = render(hosted ? h(PortalHost, { children: select }) : select);
  press(tree, one(tree, "button"));
  press(tree, one(tree, "option", "City 2"));
  press(tree, one(tree, "option", "City 4"));
  expect(calls).toEqual([[1, 4]]);
  expect(one(tree, "dialog")).toBeDefined();
});
