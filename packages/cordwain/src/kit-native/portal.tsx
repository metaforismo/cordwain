/**
 * Draws something above the rest of the app. No numbers: what is opened later is above, and what is opened from inside
 * it is above it, since it is made later.
 */
import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore, type Context, type ReactNode } from "react";
import { ThemeContext } from "../native";
import { useHostSync, View } from "#platform";
import type { StyleInput } from "./host";
import { kitError, paint, useKit } from "./kit";
import { fill, flex } from "./look";

interface Layer {
  readonly seq: number;
  readonly node: ReactNode;
  readonly modal: boolean;
}

class Layers {
  private readonly all = new Map<number, Layer>();
  private readonly listeners = new Set<() => void>();
  private list: readonly Layer[] = [];
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  readonly read = () => this.list;
  private changed(): void {
    this.list = [...this.all.values()].sort((a, b) => a.seq - b.seq);
    for (const listener of this.listeners) listener();
  }
  put(layer: Layer): void {
    this.all.set(layer.seq, layer);
    this.changed();
  }
  take(seq: number): void {
    if (this.all.delete(seq)) this.changed();
  }
}

const Host = createContext<Layers | null>(null);
export function usePortalHost() {
  return useContext(Host);
}

/** Contexts that what is drawn in a portal still reads, though it is drawn elsewhere. */
const carried: Context<unknown>[] = [ThemeContext as Context<unknown>];
/** Makes a context of yours reach into portals. Call it where the context is made, not in a component. */
export function carryThroughPortals<T>(context: Context<T>): Context<T> {
  if (!carried.includes(context as Context<unknown>)) carried.push(context as Context<unknown>);
  return context;
}

const under = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", "aria-hidden": true } as const;

export interface PortalHostProps {
  readonly children: ReactNode;
  readonly style?: StyleInput;
}

/** Around the app, once. Portals are drawn over its children. */
export function PortalHost({ children, style }: PortalHostProps): ReactNode {
  const env = useKit();
  // Fixed for each host, so the order of hooks never changes.
  useHostSync?.();
  const [layers] = useState(() => new Layers());
  const list = useSyncExternalStore(layers.subscribe, layers.read, layers.read);
  const top = list.reduce((found, layer, i) => (layer.modal ? i : found), -1);
  return (
    <Host.Provider value={layers}>
      <View style={[paint(env, 0, flex), style]}>
        <View style={paint(env, 0, flex)} {...(top >= 0 ? under : undefined)}>{children}</View>
        {list.map((layer, i) => (
          <View key={layer.seq} pointerEvents="box-none" accessibilityViewIsModal={layer.modal || undefined} style={paint(env, 0, fill)} {...(i < top ? under : undefined)}>
            {layer.node}
          </View>
        ))}
      </View>
    </Host.Provider>
  );
}

let made = 0;

export interface PortalProps {
  readonly children: ReactNode;
  /** What is under it cannot be reached by a screen reader while it is there. */
  readonly modal?: boolean;
}

/** Its children are drawn in the `PortalHost`, over everything that was there before. */
export function Portal({ children, modal = false }: PortalProps): ReactNode {
  const layers = useContext(Host);
  if (!layers) throw kitError("CWK001", "<Portal> found no <PortalHost>. Put <PortalHost> around your app, once, inside its providers.");
  const [seq] = useState(() => ++made);
  let node = children;
  // The list only grows while the app is loading, so the hooks stay the same ones.
  for (const context of carried) {
    const value = useContext(context);
    if (value !== null && value !== undefined) node = <context.Provider value={value}>{node}</context.Provider>;
  }
  useLayoutEffect(() => layers.put({ seq, node, modal }));
  useLayoutEffect(() => () => layers.take(seq), [layers, seq]);
  return null;
}
