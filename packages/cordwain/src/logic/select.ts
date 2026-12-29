import { useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { isTyping } from "./collection";
import { useListbox } from "./listbox";
import { useHeldPress } from "./menu";
import { usePanel } from "./overlay";
import type { CloseReason } from "./layers";

export interface Option<V extends string | number = string> {
  readonly value: V;
  readonly label: string;
  readonly hint?: string;
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
  /** A heading above the first of the options that share it. */
  readonly group?: string;
}

export interface SelectOptions<V extends string | number> {
  readonly options: readonly Option<V>[];
  readonly value: V | null;
  readonly onChange: (value: V) => void;
  readonly disabled?: boolean;
}

/** A button that shows the choice, and a list to make it. The focus stays on the button. */
export function useSelect<V extends string | number>({ options, value, onChange, disabled = false }: SelectOptions<V>) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const rows = useRef(new Map<number, HTMLElement>());
  const held = useHeldPress();
  const labelId = useId();
  const close = (reason: CloseReason) => {
    setOpen(false);
    if (reason === "escape" || reason === "select") button.current?.focus({ preventScroll: true });
  };
  const list = useListbox({
    count: options.length,
    isDisabled: (i) => options[i]?.disabled ?? false,
    labelOf: (i) => options[i]?.label ?? "",
    selected: options.findIndex((o) => o.value === value),
    loop: false,
    reveal: (i) => rows.current.get(i)?.scrollIntoView({ block: "nearest" }),
    onSelect: (i) => {
      const option = options[i];
      close("select");
      if (option && option.value !== value) onChange(option.value);
    },
  });
  const panel = usePanel({
    open, anchor: button, onClose: close, placement: { matchWidth: true, gap: 4 },
    onEnter: () => {
      const at = options.findIndex((o) => o.value === value);
      list.setActive(at >= 0 ? at : options.findIndex((o) => !o.disabled));
      rows.current.get(at)?.scrollIntoView({ block: "center" });
    },
  });
  const buttonProps = {
    ref: button,
    type: "button",
    role: "combobox",
    disabled,
    "aria-haspopup": "listbox",
    "aria-expanded": open,
    "aria-controls": open ? list.listProps.id : undefined,
    ...(open ? list.focusProps : undefined),
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (disabled || e.pointerType !== "mouse" || e.button !== 0) return;
      e.preventDefault();
      button.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      if (!open) held.start(e);
      setOpen(!open);
    },
    onClick(e: MouseEvent<HTMLElement>) {
      if ((e.nativeEvent as unknown as globalThis.PointerEvent).pointerType === "mouse" && e.detail > 0) return;
      setOpen(!open);
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (open) {
        // Tab keeps what is highlighted, as a native list does, and goes on to the next field.
        if (e.key === "Tab") list.choose(list.active);
        else list.onKey(e);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      } else if (isTyping(e)) {
        setOpen(true);
        list.onKey(e);
      }
    },
  } as const;
  const optionProps = (index: number) => ({
    ...list.rowProps(index),
    ref: (el: HTMLElement | null) => {
      if (el) rows.current.set(index, el);
      else rows.current.delete(index);
    },
    onPointerMove(e: PointerEvent) {
      if (e.pointerType === "mouse" && (e.movementX || e.movementY) && index !== list.active && !options[index]?.disabled) list.setActive(index);
    },
    onPointerUp(e: PointerEvent) {
      if (e.pointerType === "mouse" && e.button === 0 && held.chose(e)) list.choose(index);
    },
    onClick: () => list.choose(index),
  });
  return {
    open, mounted: panel.mounted, buttonProps, optionProps, active: list.active, labelId,
    listProps: { ...panel.props, ...list.listProps },
    selected: options.find((o) => o.value === value) ?? null,
  };
}
