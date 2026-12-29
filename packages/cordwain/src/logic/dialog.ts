import { useId, useLayoutEffect, useRef, type MouseEvent, type PointerEvent, type SyntheticEvent } from "react";
import { firstFocus } from "./dom";
import { closeTop, useLayer } from "./layers";
import { setModal } from "./modals";
import { usePresence } from "./overlay";

let locks = 0;
/** Keeps the page behind from scrolling, without a jump where the scroll bar was. */
export function useScrollLock(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return undefined;
    const { style } = document.documentElement;
    if (locks++ === 0) {
      const bar = innerWidth - document.documentElement.clientWidth;
      style.overflow = "hidden";
      if (bar > 0) style.paddingInlineEnd = `${bar}px`;
    }
    return () => {
      if (--locks === 0) {
        style.overflow = "";
        style.paddingInlineEnd = "";
      }
    };
  }, [active]);
}

export interface DialogOptions {
  readonly open: boolean;
  readonly onClose: () => void;
  /** False: only its own buttons close it. For something that must be answered. */
  readonly dismissable?: boolean;
  /** Whether Escape closes it. Default: as `dismissable`. A question takes it for "no", while a press beside it is no answer. */
  readonly escape?: boolean;
  /** Replaces hiding at once, for a panel that moves away first. */
  readonly leave?: (dialog: HTMLElement, close: () => void) => void;
  readonly enter?: (dialog: HTMLElement) => void;
}

/** The browser's modal dialog: the rest of the page cannot be reached, and the focus goes back when it closes. */
export function useDialog({ open, onClose, dismissable = true, escape = dismissable, leave, enter }: DialogOptions) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressed = useRef(false);
  const id = useId();
  const close = (el: HTMLElement) => {
    setModal(el, false);
    if (el instanceof HTMLDialogElement && el.open) el.close();
  };
  // First of all, so that a popover this was opened from sees where the focus goes and stays to take it back.
  useLayer(open, {
    close: () => escape && onClose(),
    contains: (node) => ref.current?.contains(node) ?? false,
    outside: "keep",
  });
  const mounted = usePresence(
    open,
    ref,
    (el) => {
      if (!(el instanceof HTMLDialogElement)) return;
      if (!el.open) {
        el.showModal();
        // The browser picks the close button in the corner. The first field, or the panel, is where people start.
        (firstFocus(el) ?? el).focus({ preventScroll: true });
      }
      setModal(el, true);
      enter?.(el);
    },
    (el, done) => {
      if (!leave) return close(el);
      leave(el, () => {
        close(el);
        done();
      });
      return true;
    },
  );
  // Taken off the page while open, by whoever draws it.
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el) return;
      setModal(el, false);
      // Closing is what gives the focus back, and a dialog that is only taken away never closes.
      if (el.open) el.close();
    };
  }, [mounted]);
  useScrollLock(open);
  const onBackdrop = (e: { target: EventTarget; currentTarget: EventTarget; clientX: number; clientY: number }) => {
    if (e.target !== e.currentTarget || !ref.current) return false;
    const box = ref.current.getBoundingClientRect();
    return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
  };
  return {
    ref, mounted, titleId: `${id}t`, descriptionId: `${id}d`,
    dialogProps: {
      ref,
      tabIndex: -1,
      "aria-labelledby": `${id}t`,
      onCancel(e: SyntheticEvent) {
        // The back gesture of a phone comes in here. Escape was handled before.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        closeTop();
      },
      // Both ends of the press have to be outside, or selecting text up to the edge would close it.
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        pressed.current = onBackdrop(e);
      },
      onClick: (e: MouseEvent<HTMLElement>) => {
        if (pressed.current && onBackdrop(e) && dismissable) onClose();
        pressed.current = false;
      },
    },
  } as const;
}
