import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType } from "./kit-utils";
import { actionCases } from "./kit-action-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { Link, LinkProvider, Text } = kit;
actionCases((props, fire) => h(Link, { ...props, href: "https://example.org", onClick: fire }, "Help"), "link", "Help", expect.objectContaining({ type: "click" }));
test("internal navigation uses the provided component", () => {
  const tree = render(h(LinkProvider, { component: ({ href }) => h(Text, { testID: "router" }, href), children: h(Link, { href: "/help" }, "Help") }));
  expect(tree.findByTestID("router").children).toEqual(["/help"]);
  expect(log.opened).toEqual([]);
});
test("external links bypass router and can be cancelled", () => {
  const tree = render(h(Link, { href: "https://example.org", external: true, quiet: true, style: { margin: 3 } }, "Help"));
  const link = one(tree, "link");
  expect(styleOf(link).margin).toBe(3);
  expect(link.props.accessibilityHint).toBe("Opens outside the app");
  expect(styleOf(byType(tree, "Text")[0]!).textDecorationLine).not.toBe("underline");
  press(tree, link);
  tree.update(h(Link, { href: "https://example.org", onClick: e => e.preventDefault() }, "Help"));
  press(tree, one(tree,"link"));
  expect(log.opened).toEqual(["https://example.org"]);
});
