import { createContext } from "react";
import type { HostHandle } from "./host";

export interface Entry {
  name: string;
  node: HostHandle;
  readonly focus: (() => void) | null;
  next: (action: (() => void) | undefined) => void;
}

export interface Registry {
  submit: () => void;
  add(entry: Entry): () => void;
  order(): void;
}
export const FormContext = createContext<Registry | null>(null);
