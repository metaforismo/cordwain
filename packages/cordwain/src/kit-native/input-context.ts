import { createContext, type RefObject } from "react";
import type { HostHandle } from "./host";

export interface FieldState {
  id: string;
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
export const KeyboardContext = createContext<((target: HostHandle | null) => void) | null>(null);
