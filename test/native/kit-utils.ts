import { beforeEach } from "bun:test";
import { createElement, type ReactElement, type ReactNode } from "react";
import { nativeEnvStore } from "../../packages/cordwain/src/native";
import { log } from "./rn-mock";
import { renderRN, type RenderedRNTree, type RNTreeNode } from "./rn-test-renderer";

export { log, renderRN, createElement as h };
export type { RenderedRNTree, RNTreeNode };

const open: RenderedRNTree[] = [];

/** A fresh environment and a clean log for every test, and every tree taken off again. */
export function setup(): void {
  beforeEach(() => {
    for (const tree of open.splice(0)) tree.unmount();
    nativeEnvStore.resetForTests();
    log.clear();
  });
}

export function render(element: ReactElement): RenderedRNTree {
  const tree = renderRN(element);
  open.push(tree);
  return tree;
}

export type Style = Record<string, unknown>;

/** The style a node is drawn with, laid flat, as a press would draw it when `pressed`. */
export function styleOf(node: RNTreeNode, pressed = false): Style {
  const flat: Style = {};
  const lay = (style: unknown): void => {
    if (typeof style === "function") lay(style({ pressed }));
    else if (Array.isArray(style)) style.forEach(lay);
    else if (style) Object.assign(flat, style);
  };
  lay(node.props.style);
  return flat;
}

export function all(tree: RenderedRNTree, role: string): RNTreeNode[] {
  return tree.findAll((n) => n.props.role === role || n.props.accessibilityRole === role);
}

export function one(tree: RenderedRNTree, role: string, name?: string): RNTreeNode {
  const found = all(tree, role).filter((n) => name === undefined || nameOf(n) === name);
  if (found.length !== 1) throw new Error(`Expected one ${role}${name ? ` named "${name}"` : ""}, found ${found.length}.`);
  return found[0]!;
}

export const textOf = (node: RNTreeNode | string | null): string => (node === null ? "" : typeof node === "string" ? node : node.children.map(textOf).join(""));
export const nameOf = (node: RNTreeNode): string => String(node.props["aria-label"] ?? node.props.accessibilityLabel ?? textOf(node));

export const byType = (tree: RenderedRNTree, type: string) => tree.findAll((n) => n.type === type);

export function call(node: RNTreeNode, prop: string, ...args: unknown[]): unknown {
  const fn = node.props[prop];
  if (typeof fn !== "function") throw new Error(`The node has no ${prop}.`);
  return fn(...args);
}

export const press = (tree: RenderedRNTree, node: RNTreeNode) => tree.act(() => void (node.props.onPress as ((e: object) => void) | undefined)?.({ nativeEvent: {} }));

export const layout = (tree: RenderedRNTree, node: RNTreeNode, width: number, height = 44, x = 0, y = 0) => tree.act(() => void call(node, "onLayout", { nativeEvent: { layout: { x, y, width, height } } }));

export type Children = ReactNode;
