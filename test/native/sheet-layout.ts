import { strict as assert } from "node:assert";
import type { RenderedRNTree, RNTreeNode } from "./rn-test-renderer";

function words(node: RNTreeNode | string): string {
  return typeof node === "string" ? node : node.children.map(words).join("");
}

export function checkSheetLayout(tree: RenderedRNTree, welt: boolean, large: boolean) {
  function measure(label: string, height: number) {
    const layout = tree.findAll(n => words(n) === label && typeof n.props.onLayout === "function")[0]?.props.onLayout;
    if (typeof layout !== "function") throw new Error("Missing layout for " + label);
    const box = { width: 390, height, x: 0, y: 0 };
    tree.act(() => layout(welt ? box : { nativeEvent: { layout: box } }));
  }
  measure("Departure", 90);
  measure("Save", large ? 71 : 70);
  const lists = tree.findAll(n => n.type === (welt ? "Scroll" : "ScrollView"));
  assert.equal(lists.length, 2);
  const list = lists[large ? 0 : 1]!;
  assert.equal(lists[large ? 1 : 0]!.props.scrollEnabled, false);
  if (!welt) assert.equal(list.props.scrollEnabled, true);
  assert.equal(words(list), large ? "DepartureTrainSave" : "Train");
  assert.equal(tree.findAll(n => words(n) === "DepartureTrainSave").length > 0, true);
}
