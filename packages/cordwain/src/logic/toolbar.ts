import { useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent } from "react";
import { isRtl } from "./dom";

const USABLE = "button,input:not([type=hidden]),select,textarea,a[href],[tabindex]";
const usable = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>(USABLE)].filter((el) => !el.closest("[popover],dialog") && !el.matches(":disabled") && el.checkVisibility());

/**
 * Whatever is in it is one stop for Tab, and the arrow keys go along it. The controls inside keep their own keys: a field
 * gives an arrow away only from the end of its text.
 */
export function useToolbar() {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLElement | null>(null);
  const settle = () => {
    if (!box.current) return;
    const all = usable(box.current);
    if (!last.current || !all.includes(last.current)) last.current = all[0] ?? null;
    for (const el of all) {
      const index = el === last.current ? 0 : -1;
      if (el.tabIndex !== index) el.tabIndex = index;
    }
  };
  // What is in it can change with every drawing.
  useLayoutEffect(settle);
  return {
    ref: box,
    role: "toolbar",
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest("[popover],dialog")) return;
      last.current = e.target;
      settle();
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const el = e.target as HTMLElement;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !box.current || el.closest("[popover],dialog")) return;
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step && e.key !== "Home" && e.key !== "End") return;
      const rtl = isRtl(box.current);
      if (el instanceof HTMLInputElement && el.type === "text") {
        const at = el.selectionStart === el.selectionEnd ? el.selectionStart : null;
        if (!step || at === null || (step > 0 !== rtl ? at < el.value.length : at > 0)) return;
      } else if (el instanceof HTMLInputElement && (el.type === "range" || el.type === "radio")) return;
      const all = usable(box.current);
      const from = all.indexOf(el);
      const next = step ? all[(from + (rtl ? -step : step) + all.length) % all.length] : e.key === "Home" ? all[0] : all.at(-1);
      e.preventDefault();
      next?.focus();
    },
  } as const;
}
