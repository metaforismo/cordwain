import { createContext, useSyncExternalStore, type RefObject } from "react";
import type { HostHandle } from "./host";

export interface FieldState {
  id: string;
  name?: string;
  next?: () => void;
  label: string;
  hint?: string;
  invalid: boolean;
  required: boolean;
  input: RefObject<HostHandle | null>;
  frame: RefObject<HostHandle | null>;
}
export const FieldContext = createContext<FieldState | null>(null);
export const GroupContext = createContext<{
  input: RefObject<HostHandle | null>;
  disabled: boolean;
  focus: (value: boolean) => void;
} | null>(null);
export const PanelFields = createContext<((delta: number) => void) | null>(null);
export const KeyboardContext = createContext<((target: HostHandle | null, layout?: boolean) => void) | null>(null);

const labels = new Map<string, string>();
const listeners = new Set<() => void>();
export const inputs = new Map<string, HostHandle>();

export function registerLabel(id: string, label: string) {
  labels.set(id, label);
  for (const listener of listeners) listener();
  return () => {
    if (labels.get(id) === label) labels.delete(id);
    for (const listener of listeners) listener();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const idle = () => () => {};
export function useLabel(id?: string) {
  const read = () => id ? labels.get(id) : undefined;
  return useSyncExternalStore(id ? subscribe : idle, read, read);
}
