/** Modal dialogs that are open, the newest last. Whatever is outside the newest one cannot be reached. */
const open: HTMLElement[] = [];
const listeners = new Set<(top: HTMLElement | null) => void>();

export const topModal = (): HTMLElement | null => open.at(-1) ?? null;

export function setModal(element: HTMLElement, on: boolean): void {
  const at = open.indexOf(element);
  if (at >= 0 === on) return;
  if (on) open.push(element);
  else open.splice(at, 1);
  for (const tell of listeners) tell(topModal());
}

/** Calls back at once with every change, before a dialog leaves the page. */
export function onModals(tell: (top: HTMLElement | null) => void): () => void {
  listeners.add(tell);
  return () => listeners.delete(tell);
}
