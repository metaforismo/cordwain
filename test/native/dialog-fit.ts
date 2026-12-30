import { strict as assert } from "node:assert";
import type { RenderedRNTree, RNTreeNode } from "./rn-test-renderer";

function words(n: RNTreeNode | string): string {
  return typeof n === "string" ? n : n.children.map(words).join("");
}
function flat(n: RNTreeNode) {
  return Object.assign({}, [n.props.style].flat(8).filter(Boolean).reduce<object>((out, s) => Object.assign(out, s), {})) as Record<string, unknown>;
}
export function checkFit(tree: RenderedRNTree, welt: boolean, alert: boolean) {
  function measure(label: string, height: number) {
    const node = tree.findAll(n => typeof n.props.onLayout === "function" && words(n) === label)[0];
    const layout = node?.props.onLayout;
    if (typeof layout !== "function") throw new Error("Missing " + label);
    const box = { width: 360, height, x: 0, y: 0 };
    tree.act(() => layout(welt ? box : { nativeEvent: { layout: box } }));
  }
  measure("Title", 70);
  measure(alert ? "CancelSave" : "Save", 76);
  for (const body of [80, 48]) {
    measure("Body", body);
    const panel = tree.findAll(n => (n.props.role ?? n.props.accessibilityRole) === (alert ? "alertdialog" : "dialog"))[0]!;
    assert.equal(flat(panel).height, 70 + 76 + body);
  }
  const header = tree.findAll(n => words(n) === "Title" && flat(n).flexDirection === "row")[0]!;
  assert.equal(flat(header).paddingTop, 20);
  assert.equal(flat(header).alignItems, "flex-start");
}
