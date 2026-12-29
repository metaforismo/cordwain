import { useLayoutEffect, useRef } from "react";
import { useLatest } from "./dom";

/** Moves a mark under the chosen item. Only the mark is written to, nothing renders. */
export function useMark(index: number) {
  const group = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const put = useLatest((to: number) => {
    const item = group.current?.querySelectorAll<HTMLElement>("[data-item]")[to];
    const el = mark.current;
    if (!el) return;
    el.style.visibility = item ? "" : "hidden";
    if (!item) return;
    if (!placed.current) el.style.transition = "none";
    el.style.translate = `${item.offsetLeft}px`;
    el.style.width = `${item.offsetWidth}px`;
    if (!placed.current) {
      // Drawn once where it belongs, so it does not fly in from the corner.
      void el.offsetWidth;
      el.style.transition = "";
      placed.current = true;
    }
  });
  const current = useLatest(() => put(index));
  useLayoutEffect(current, [index, current]);
  useLayoutEffect(() => {
    if (!group.current) return undefined;
    const sizes = new ResizeObserver(() => {
      placed.current = false;
      current();
    });
    sizes.observe(group.current);
    // The places are from the left, so another writing direction moves them all.
    const direction = new MutationObserver(() => {
      placed.current = false;
      current();
    });
    direction.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => {
      sizes.disconnect();
      direction.disconnect();
    };
  }, [current]);
  return { group, mark, put };
}
