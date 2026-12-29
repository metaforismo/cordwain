import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { createTypeahead, isTyping, moveTo, nearest, type Collection } from "./collection";
import { isRtl, useLatest } from "./dom";
import type { CloseReason } from "./layers";
import { usePanel, useOpen } from "./overlay";
import type { Box, Placement } from "./position";

export interface MenuAction {
  readonly type?: "action";
  readonly label: string;
  readonly icon?: ReactNode;
  /** A second, quieter line. */
  readonly hint?: string;
  /** Shown at the end, as `Kbd` writes it: "Mod K". The menu does not listen for it. */
  readonly shortcut?: string;
  readonly disabled?: boolean;
  readonly danger?: boolean;
  /** Makes it something to switch on and off. */
  readonly checked?: boolean;
  /** One of several, of which one is on. */
  readonly radio?: boolean;
  /** Stays open after it was used. */
  readonly keepOpen?: boolean;
  readonly onSelect?: () => void;
  readonly items?: readonly MenuItem[];
}
export type MenuItem = MenuAction | { readonly type: "separator" } | { readonly type: "heading"; readonly label: string };

const isAction = (item: MenuItem | undefined): item is MenuAction => item !== undefined && (item.type === undefined || item.type === "action");

/** How a menu was opened decides what has the focus in it. */
type Start = "first" | "last" | "none";

export interface TriggerProps {
  readonly ref: Ref<HTMLButtonElement>;
  readonly id: string;
  readonly "aria-haspopup": "menu";
  readonly "aria-expanded": boolean;
  readonly "aria-controls": string | undefined;
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onClick(event: MouseEvent<HTMLElement>): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
}

/**
 * A press of the mouse that opened a panel can go on into it: press, move to an item, let go.
 * A quick click just opens.
 */
export function useHeldPress() {
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const start = useCallback((e: PointerEvent) => {
    press.current = { x: e.clientX, y: e.clientY, at: performance.now() };
    addEventListener("pointerup", () => setTimeout(() => (press.current = null), 0), { once: true });
  }, []);
  const chose = useCallback((e: PointerEvent) => {
    const from = press.current;
    return from !== null && (performance.now() - from.at > 300 || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6);
  }, []);
  return { start, chose };
}

export interface MenuOptions {
  readonly items: readonly MenuItem[];
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly placement?: Placement;
}

/** The button that opens a menu, and the menu. */
export function useMenu({ items, open: controlled, onOpenChange, placement = {} }: MenuOptions) {
  const [open, setOpen] = useOpen(controlled, onOpenChange);
  const [start, setStart] = useState<Start>("none");
  const trigger = useRef<HTMLButtonElement>(null);
  const held = useHeldPress();
  const id = useId();
  const show = (how: Start) => {
    setStart(how);
    setOpen(true);
  };
  const close = (reason: CloseReason) => {
    setOpen(false);
    if (reason !== "focus" && reason !== "blur") trigger.current?.focus({ preventScroll: true });
  };
  const triggerProps: TriggerProps = {
    ref: trigger,
    id: `${id}t`,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": open ? `${id}m` : undefined,
    onPointerDown(e) {
      if (e.pointerType !== "mouse" || e.button !== 0 || e.ctrlKey) return;
      e.preventDefault();
      trigger.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      if (open) return close("outside");
      held.start(e);
      show("none");
    },
    onClick(e) {
      // The mouse has done it already. What is left is touch, a key, or a screen reader.
      if ((e.nativeEvent as unknown as globalThis.PointerEvent).pointerType === "mouse" && e.detail > 0) return;
      if (open) close("outside");
      else show(e.detail === 0 ? "first" : "none");
    },
    onKeyDown(e) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      show(e.key === "ArrowDown" ? "first" : "last");
    },
  };
  return { open, close, triggerProps, panel: { items, open, close, anchor: trigger, placement, start, held, id: `${id}m`, labelledBy: `${id}t` } };
}

export interface MenuPanelOptions {
  readonly items: readonly MenuItem[];
  readonly open: boolean;
  /** Closes this menu. `all` also closes the menus it came from. */
  readonly close: (reason: CloseReason, all?: boolean) => void;
  readonly anchor: React.RefObject<HTMLElement | null>;
  readonly point?: Box | null;
  readonly placement: Placement;
  readonly start: Start;
  readonly held?: ReturnType<typeof useHeldPress>;
  readonly id: string;
  readonly labelledBy?: string | undefined;
  readonly label?: string | undefined;
  /** Whether this menu hangs from an item of another one. */
  readonly nested?: boolean;
}

/** The menu itself. Items take the real focus, which is what screen readers follow best. */
export function useMenuPanel({ items, open, close, anchor, point, placement, start, held, id, labelledBy, label, nested = false }: MenuPanelOptions) {
  const elements = useRef(new Map<number, HTMLElement>());
  const [active, setActive] = useState(-1);
  const [sub, setSub] = useState<{ index: number; start: Start } | null>(null);
  const typeahead = useRef(createTypeahead()).current;
  const timer = useRef(0);
  const lastX = useRef(0);
  const collection: Collection & { labelOf: (i: number) => string } = {
    count: items.length,
    isDisabled: (i) => !isAction(items[i]),
    labelOf: (i) => {
      const item = items[i];
      return isAction(item) ? item.label : "";
    },
  };
  const panel = usePanel({
    open, anchor, placement, point: point ?? null,
    // A submenu lets its parent decide: a press on the parent is not a press outside.
    outside: nested ? "through" : "swallow",
    onClose: (reason) => close(reason),
    onEnter: (el) => {
      const first = start === "first" ? nearest(collection, 0, 1) : start === "last" ? nearest(collection, items.length - 1, -1) : -1;
      setActive(first);
      // A submenu that opened by itself leaves the focus on the item it belongs to.
      if (first >= 0 || !nested) (elements.current.get(first) ?? el).focus({ preventScroll: true });
    },
  });
  const isOpen = useLatest(() => open);
  useLayoutEffect(() => {
    if (open) return undefined;
    clearTimeout(timer.current);
    setSub(null);
    setActive(-1);
    typeahead.reset();
    return undefined;
  }, [open, typeahead]);
  useLayoutEffect(() => () => clearTimeout(timer.current), []);

  const focus = (index: number) => {
    setActive(index);
    (elements.current.get(index) ?? panel.ref.current)?.focus({ preventScroll: true });
    elements.current.get(index)?.scrollIntoView({ block: "nearest" });
  };
  const use = (index: number, how: Start) => {
    const item = items[index];
    if (!isAction(item) || item.disabled) return;
    if (item.items) {
      clearTimeout(timer.current);
      setActive(index);
      setSub({ index, start: how });
      return;
    }
    // Closed first, so that a dialog opened by the item is the one that keeps the focus.
    if (!item.keepOpen) close("select", true);
    item.onSelect?.();
  };

  const menuProps = {
    ...panel.props,
    id,
    role: "menu",
    tabIndex: -1,
    "aria-labelledby": labelledBy,
    "aria-label": label,
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (e.defaultPrevented) return;
      const forward = isRtl(e.currentTarget) ? "ArrowLeft" : "ArrowRight";
      const back = forward === "ArrowRight" ? "ArrowLeft" : "ArrowRight";
      const item = items[active];
      const next = moveTo(collection, active, e.key, { loop: true });
      if (next !== null) focus(next);
      else if (e.key === "Enter" || (e.key === " " && !typeahead.active())) use(active, "first");
      else if (e.key === forward && isAction(item) && item.items) use(active, "first");
      else if (e.key === back && nested) close("escape");
      else if (e.key === "Tab") {
        // Closed, the focus is on the button again, and the browser moves on from there.
        close("select", true);
        return;
      } else if (isTyping(e)) {
        const found = typeahead.find(e.key, collection, active);
        if (found >= 0) focus(found);
      } else return;
      e.preventDefault();
      // A menu inside this one is a child of it, and its keys are its own.
      e.stopPropagation();
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      // Arrived in the submenu: what was crossed on the way there no longer counts.
      if (sub && e.target instanceof Element && e.target.closest("[role=menu]") !== e.currentTarget) clearTimeout(timer.current);
    },
    onPointerLeave(e: PointerEvent<HTMLElement>) {
      if (e.pointerType !== "mouse" || sub || !isOpen()) return;
      focus(-1);
    },
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  } as const;

  const itemProps = (index: number) => {
    const item = items[index] as MenuAction;
    const hasSub = item.items !== undefined;
    return {
      ref: (el: HTMLElement | null) => {
        if (el) elements.current.set(index, el);
        else elements.current.delete(index);
      },
      id: `${id}-${index}`,
      role: item.checked === undefined ? "menuitem" : item.radio ? "menuitemradio" : "menuitemcheckbox",
      tabIndex: -1,
      "aria-checked": item.checked,
      "aria-disabled": item.disabled || undefined,
      "aria-haspopup": hasSub ? ("menu" as const) : undefined,
      "aria-expanded": hasSub ? sub?.index === index : undefined,
      "data-active": active === index || sub?.index === index || undefined,
      onPointerMove(e: PointerEvent<HTMLElement>) {
        // A list that scrolls under a still pointer sends moves without any distance.
        if (e.pointerType !== "mouse" || (!e.movementX && !e.movementY)) return;
        const rtl = isRtl(e.currentTarget);
        const toward = sub !== null && sub.index !== index && (rtl ? e.clientX < lastX.current : e.clientX > lastX.current);
        lastX.current = e.clientX;
        if (active === index && (sub === null || sub.index === index) && (!hasSub || sub)) return;
        clearTimeout(timer.current);
        const change = () => {
          if (!isOpen()) return;
          if (sub && sub.index !== index) setSub(null);
          focus(index);
          if (hasSub && !item.disabled) timer.current = window.setTimeout(() => isOpen() && setSub({ index, start: "none" }), 120);
        };
        // On the way to the open submenu the pointer crosses other items. Give it time to arrive.
        if (toward) timer.current = window.setTimeout(change, 260);
        else change();
      },
      onPointerUp(e: PointerEvent<HTMLElement>) {
        if (e.pointerType === "mouse" && e.button === 0 && held?.chose(e)) use(index, "none");
      },
      onClick(e: MouseEvent<HTMLElement>) {
        e.stopPropagation();
        use(index, e.detail === 0 ? "first" : "none");
      },
    } as const;
  };

  /** Everything the submenu of one item needs, or null when it is closed. */
  const subPanel = (index: number): MenuPanelOptions | null => {
    const item = items[index];
    if (!isAction(item) || !item.items) return null;
    const isThis = sub?.index === index;
    return {
      items: item.items,
      open: open && isThis,
      close(reason, all) {
        setSub(null);
        if (all) close(reason, true);
        else if (reason === "escape") focus(index);
      },
      anchor: { get current() { return elements.current.get(index) ?? null; } },
      placement: { side: "end", align: "start", gap: 2 },
      start: isThis ? sub.start : "none",
      id: `${id}-${index}m`,
      labelledBy: `${id}-${index}`,
      nested: true,
      ...(held && { held }),
    };
  };
  return { mounted: panel.mounted, menuProps, itemProps, subPanel, active };
}
