import "./kit-setup";
import { expect, test } from "bun:test";
import { createTable, getNativeEnv, resolveProps } from "../../packages/cordwain/src/native";
import { h, render, styleOf } from "./kit-utils";
import { Text } from "./rn-mock";

const base = getNativeEnv();
const env = {
  ...base, fontScale: 2, customTokens: {},
  config: { ...base.config, text: { ...base.config.text, body: { size: "17px", line: "24px", weight: 420 } } },
};
const table = createTable({
  token: { o: 0, deps: 0, tok: { fontSize: { k: "text", e: "body", p: "size" }, lineHeight: { k: "text", e: "body", p: "line" } } },
  preset: { o: 0, deps: 0, slots: [
    { p: "fontSize", lh: "", m: 3, sc: "size", r: "" },
    { p: "lineHeight", lh: "", m: 3, sc: "line", r: "" },
  ] },
  relative: { o: 0, deps: 0, slots: [
    { p: "fontSize", lh: "", m: 1, sc: "", r: "" },
    { p: "lineHeight", lh: "", m: 1, sc: "", r: "" },
  ] },
  dynamic: { o: 0, deps: 0, dyn: { fontSize: { k: "font", v: 17 }, lineHeight: { k: "lh", f: 1.5 } } },
});

for (const [name, values] of [["token", []], ["preset", ["body", "body"]], ["relative", ["1.0625rem", "1.5em"]], ["dynamic", []]] as const) {
  test(`React Native scales ${name} text once at 200%`, () => {
    const tree = render(h(Text, { testID: "body", allowFontScaling: true, ...resolveProps(table[name], env, values) }, "Body"));
    const host = tree.findByTestID("body");
    expect(host.props.allowFontScaling).toBe(true);
    expect(styleOf(host)).toEqual({ fontSize: 17, lineHeight: 24 });
    tree.unmount();
  });
}
