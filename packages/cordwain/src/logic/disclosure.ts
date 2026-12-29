import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { useLatest, whenSettled } from "./dom";

/**
 * Something that opens under its own button. Closed, its words can still be found with the browser's search, which opens it.
 * Its height is CSS: a row that goes from `0fr` to `1fr`, so it can turn round at any point on its way.
 */
export function useDisclosure({ open, onOpenChange, disabled = false }: { readonly open: boolean; readonly onOpenChange: (open: boolean) => void; readonly disabled?: boolean | undefined }) {
  const id = useId();
  const inner = useRef<HTMLDivElement>(null);
  const change = useLatest(onOpenChange);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return undefined;
    const shut = () => el.setAttribute("hidden", "until-found");
    if (open) el.removeAttribute("hidden");
    else if (first.current) shut();
    first.current = false;
    // Out of the reach of Tab at once, out of sight when the movement ends.
    el.inert = !open;
    const stop = open || !el.parentElement ? undefined : whenSettled(el.parentElement, shut);
    const found = () => change(true);
    el.addEventListener("beforematch", found);
    return () => {
      stop?.();
      el.removeEventListener("beforematch", found);
    };
  }, [open, change]);
  return {
    buttonProps: { type: "button", id: `${id}b`, "aria-expanded": open, "aria-controls": id, disabled, onClick: () => onOpenChange(!open) } as const,
    /** On the element right inside the one whose rows open. */
    panelProps: { ref: inner, id, "aria-labelledby": `${id}b` } as const,
  };
}

/** The arrow keys go from one heading to the next. Tab does so as well. */
export function headingKeys(e: KeyboardEvent<HTMLElement>): void {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-heading]:not(:disabled)")].filter((b) => b.closest("[data-accordion]") === e.currentTarget);
  const at = all.indexOf(e.target as HTMLElement);
  if (at < 0 || !all.length) return;
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  all[(to + all.length) % all.length]?.focus();
}
