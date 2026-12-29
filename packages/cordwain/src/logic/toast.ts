import { useSyncExternalStore, type ReactNode } from "react";

export interface ToastOptions {
  /** One toast for each id: the same id again changes the one that is there. */
  readonly id?: string;
  readonly kind?: "info" | "success" | "warning" | "error";
  readonly detail?: ReactNode;
  readonly action?: { readonly label: string; readonly run: () => void };
  /** Milliseconds on screen. Infinity stays until it is closed. */
  readonly duration?: number;
  readonly onClose?: () => void;
}
export interface Toast extends Omit<ToastOptions, "id"> {
  readonly id: string;
  readonly title: ReactNode;
  readonly open: boolean;
  /** Changes with every update, so that the clock starts again. */
  readonly version: number;
}

let toasts: readonly Toast[] = [];
let counter = 0;
const listeners = new Set<() => void>();
const set = (next: readonly Toast[]) => {
  toasts = next;
  for (const tell of listeners) tell();
};

/** Says something briefly, from anywhere. Returns the id. */
export function toast(title: ReactNode, options: ToastOptions = {}): string {
  const id = options.id ?? `t${++counter}`;
  const before = toasts.find((t) => t.id === id);
  const next: Toast = { ...options, id, title, open: true, version: (before?.version ?? 0) + 1 };
  set(before ? toasts.map((t) => (t.id === id ? next : t)) : [...toasts, next]);
  return id;
}

export function closeToast(id?: string): void {
  for (const t of toasts) if (t.open && (id === undefined || t.id === id)) t.onClose?.();
  set(toasts.map((t) => (id === undefined || t.id === id ? { ...t, open: false } : t)));
}

/** Once it has faded. */
export const removeToast = (id: string): void => set(toasts.filter((t) => t.id !== id || t.open));

const EMPTY: readonly Toast[] = [];
export const useToasts = (): readonly Toast[] =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => toasts,
    () => EMPTY,
  );

/** Reading time: longer texts and texts with an action stay longer. Errors stay until they are closed. */
export function durationOf({ duration, kind, title, detail, action }: Toast): number {
  if (duration !== undefined) return duration;
  if (kind === "error") return Infinity;
  const length = (typeof title === "string" ? title.length : 40) + (typeof detail === "string" ? detail.length : detail ? 60 : 0);
  return Math.min(12_000, Math.max(action ? 7000 : 4000, 2500 + length * 60));
}
