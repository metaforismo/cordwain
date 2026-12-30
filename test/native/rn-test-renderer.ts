/**
 * Zero-dependency React 19 New Architecture (Fabric-shaped) test renderer helper.
 * Executes real React 19 Fiber reconciliation (hooks, useSyncExternalStore, useContext,
 * useEffect, memo, batching) via a minimal in-memory DOM host and exposes the exact RN
 * host tree (`View`, `Text`, `Pressable`, `AnimatedView` with JS `style` objects preserved).
 */
import { act, createElement, useImperativeHandle, useRef, type ReactElement, type ReactNode, type Ref } from "react";
import { createRoot, type Root } from "react-dom/client";

export interface RNTreeNode {
  readonly type: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: readonly (RNTreeNode | string)[];
}

// Track live RN props directly on host nodes (since DOM stringifies attributes).
const hostPropsMap = new WeakMap<object, Record<string, unknown>>();

class MiniNode {
  nodeType: number;
  nodeName: string;
  tagName: string;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  ownerDocument: MiniDocument | null = null;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  nodeValue: string | null = null;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  private listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  constructor(nodeType: number, name: string, doc: MiniDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = name;
    this.tagName = name;
    this.ownerDocument = doc;
  }

  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): MiniNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return i >= 0 ? (this.parentNode.childNodes[i + 1] ?? null) : null;
  }
  get textContent(): string {
    if (this.nodeType === 3) return this.nodeValue ?? "";
    return this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    if (this.nodeType === 3) {
      this.nodeValue = v;
    } else {
      this.childNodes = v ? [new MiniNode(3, "#text", this.ownerDocument)] : [];
      if (this.childNodes[0]) {
        this.childNodes[0].nodeValue = v;
        this.childNodes[0].parentNode = this;
      }
    }
  }
  appendChild(child: MiniNode): MiniNode {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  insertBefore(child: MiniNode, before: MiniNode | null): MiniNode {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    const idx = before ? this.childNodes.indexOf(before) : -1;
    if (idx >= 0) this.childNodes.splice(idx, 0, child);
    else this.childNodes.push(child);
    return child;
  }
  removeChild(child: MiniNode): MiniNode {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) this.childNodes.splice(idx, 1);
    child.parentNode = null;
    return child;
  }
  setAttribute(k: string, v: string): void {
    this.attributes[k] = String(v);
  }
  removeAttribute(k: string): void {
    delete this.attributes[k];
  }
  getAttribute(k: string): string | null {
    return k in this.attributes ? this.attributes[k]! : null;
  }
  addEventListener(type: string, fn: (...args: unknown[]) => void): void {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(fn);
  }
  removeEventListener(type: string, fn: (...args: unknown[]) => void): void {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(): boolean {
    return true;
  }
}

class MiniDocument extends MiniNode {
  defaultView: unknown;
  documentElement: MiniNode;
  body: MiniNode;
  head: MiniNode;

  constructor() {
    super(9, "#document", null);
    this.documentElement = new MiniNode(1, "HTML", this);
    this.head = new MiniNode(1, "HEAD", this);
    this.body = new MiniNode(1, "BODY", this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.defaultView = globalThis;
  }

  createElement(tag: string): MiniNode {
    return new MiniNode(1, tag.toUpperCase(), this);
  }
  createElementNS(_ns: string, tag: string): MiniNode {
    return new MiniNode(1, tag.toUpperCase(), this);
  }
  createTextNode(text: string): MiniNode {
    const n = new MiniNode(3, "#text", this);
    n.nodeValue = String(text);
    return n;
  }
  createComment(text: string): MiniNode {
    const n = new MiniNode(8, "#comment", this);
    n.nodeValue = String(text);
    return n;
  }
}

let envInstalled = false;
function ensureMiniDom(): MiniDocument {
  const g = globalThis as Record<string, unknown>;
  g.IS_REACT_ACT_ENVIRONMENT = true;
  if (!envInstalled || !g.document) {
    const doc = new MiniDocument();
    class DummyEl extends MiniNode {}
    class DummyEvent {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
      preventDefault() {}
      stopPropagation() {}
    }
    g.document = doc;
    g.window = g;
    g.HTMLElement = MiniNode;
    g.Element = MiniNode;
    g.Node = MiniNode;
    g.Document = MiniDocument;
    g.DocumentFragment = DummyEl;
    g.SVGElement = DummyEl;
    g.Text = DummyEl;
    g.Comment = DummyEl;
    g.HTMLIFrameElement = DummyEl;
    g.HTMLInputElement = DummyEl;
    g.HTMLTextAreaElement = DummyEl;
    g.HTMLSelectElement = DummyEl;
    g.HTMLButtonElement = DummyEl;
    g.HTMLFormElement = DummyEl;
    g.HTMLOptionElement = DummyEl;
    g.HTMLScriptElement = DummyEl;
    g.Event = DummyEvent;
    g.CustomEvent = DummyEvent;
    g.navigator = g.navigator ?? { userAgent: "cordwain-native-test" };
    envInstalled = true;
    return doc;
  }
  return g.document as MiniDocument;
}

/** Fabric-shaped mock RN host components that capture exact JS style & event props on the rendered tree. */
export function makeHostComponent(displayName: string, tag: string, handle?: (props: () => Record<string, unknown>) => object, draw?: (props: Record<string, unknown>) => void) {
  const Comp = (props: Record<string, unknown>): ReactElement => {
    draw?.(props);
    const { children, ref, ...rest } = props;
    const latest = useRef(rest);
    latest.current = rest;
    useImperativeHandle(ref as Ref<object> | undefined, () => handle?.(() => latest.current) ?? {}, []);
    const refCb = (node: unknown) => {
      if (node && typeof node === "object") {
        hostPropsMap.set(node, { ...rest, __rnType: displayName });
      }
    };
    return createElement(tag, { ref: refCb, "data-rn": displayName }, children as ReactNode);
  };
  Comp.displayName = displayName;
  return Comp;
}

export const View = makeHostComponent("View", "rn-view");
export const Text = makeHostComponent("Text", "rn-text");
export const Pressable = makeHostComponent("Pressable", "rn-pressable");
export const AnimatedView = makeHostComponent("Animated.View", "rn-animated-view");

function serializeNode(node: MiniNode): RNTreeNode | string | null {
  if (node.nodeType === 3) return node.nodeValue ?? "";
  if (node.nodeType !== 1) return null;
  const captured = hostPropsMap.get(node);
  const type = (captured?.__rnType as string | undefined) ?? node.tagName.toLowerCase();
  const props: Record<string, unknown> = {};
  if (captured) {
    for (const [k, v] of Object.entries(captured)) {
      if (k !== "__rnType") props[k] = v;
    }
  }
  const children: (RNTreeNode | string)[] = [];
  for (const ch of node.childNodes) {
    const s = serializeNode(ch);
    if (s !== null) children.push(s);
  }
  return { type, props, children };
}

export interface RenderedRNTree {
  toJSON(): RNTreeNode | null;
  findAll(predicate: (node: RNTreeNode) => boolean): RNTreeNode[];
  findByTestID(testID: string): RNTreeNode;
  update(element: ReactElement): void;
  act(fn: () => void): void;
  unmount(): void;
}

export function renderRN(element: ReactElement): RenderedRNTree {
  const doc = ensureMiniDom();
  const container = doc.createElement("div");
  doc.body.appendChild(container);
  let root: Root | null = null;

  act(() => {
    root = createRoot(container as unknown as HTMLElement);
    root.render(element);
  });

  const toJSON = (): RNTreeNode | null => {
    const first = container.firstChild;
    if (!first) return null;
    const res = serializeNode(first);
    return typeof res === "string" ? null : res;
  };

  const findAll = (predicate: (node: RNTreeNode) => boolean): RNTreeNode[] => {
    const out: RNTreeNode[] = [];
    const walk = (n: RNTreeNode | string | null) => {
      if (!n || typeof n === "string") return;
      if (predicate(n)) out.push(n);
      for (const ch of n.children) walk(ch);
    };
    for (const child of container.childNodes) walk(serializeNode(child));
    return out;
  };

  return {
    toJSON,
    findAll,
    findByTestID(testID: string): RNTreeNode {
      const found = findAll((n) => n.props.testID === testID);
      if (!found.length) throw new Error(`No RN node found with testID="${testID}".`);
      return found[0]!;
    },
    update(next: ReactElement): void {
      act(() => {
        root?.render(next);
      });
    },
    act(fn: () => void): void {
      act(fn);
    },
    unmount(): void {
      act(() => {
        root?.unmount();
      });
      container.parentNode?.removeChild(container);
    },
  };
}
