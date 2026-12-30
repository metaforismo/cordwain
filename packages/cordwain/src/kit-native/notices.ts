import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";

// A native Modal is a separate window. Draw notices inside the highest one.
let top: object | undefined;
let content: ReactNode = null;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify() {
  for (const listener of listeners) listener();
}
export function moveNotices(id?: object) {
  top = id;
  notify();
}
export function NoticeSlot({ id }: { id: object }) {
  const read = () => top === id ? content : null;
  return useSyncExternalStore(subscribe, read, read);
}
const current = () => top;
export function useNotices(node: ReactNode) {
  const target = useSyncExternalStore(subscribe, current, current);
  useLayoutEffect(() => {
    content = node;
    notify();
    return () => { if (content === node) { content = null; notify(); } };
  }, [node]);
  return target ? null : node;
}
