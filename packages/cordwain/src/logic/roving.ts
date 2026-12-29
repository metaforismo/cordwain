import { useRef, type KeyboardEvent } from "react";
import { nearest, type Collection } from "./collection";
import { isRtl } from "./dom";

/** A row of buttons that is one stop for Tab. The arrow keys move inside it, the way the text runs. */
export function useRoving({ count, isDisabled, selected, onSelect }: Collection & { readonly selected: number; readonly onSelect: (index: number) => void }) {
  const elements = useRef<(HTMLElement | null)[]>([]);
  const items = { count, ...(isDisabled && { isDisabled }) };
  const stop = selected >= 0 && !isDisabled?.(selected) ? selected : nearest(items, 0, 1);
  const go = (index: number) => {
    if (index < 0) return;
    onSelect(index);
    elements.current[index]?.focus();
  };
  return (index: number) => ({
    ref: (el: HTMLElement | null) => {
      elements.current[index] = el;
    },
    tabIndex: index === stop ? 0 : -1,
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const rtl = isRtl(e.currentTarget);
      const step = e.key === (rtl ? "ArrowLeft" : "ArrowRight") || e.key === "ArrowDown" ? 1 : e.key === (rtl ? "ArrowRight" : "ArrowLeft") || e.key === "ArrowUp" ? -1 : 0;
      if (step) {
        const next = nearest(items, index + step, step);
        go(next >= 0 ? next : nearest(items, step > 0 ? 0 : count - 1, step));
      } else if (e.key === "Home") go(nearest(items, 0, 1));
      else if (e.key === "End") go(nearest(items, count - 1, -1));
      else return;
      e.preventDefault();
    },
  });
}
