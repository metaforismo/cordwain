import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { createTypeahead, isTyping, moveTo, nearest, type Collection } from "./collection";
import { useLatest } from "./dom";

export interface ListboxOptions extends Collection {
  readonly labelOf: (index: number) => string;
  /** The chosen row, -1 for none. */
  readonly selected: number;
  readonly onSelect: (index: number) => void;
  /** Brings a row into view. */
  readonly reveal: (index: number) => void;
  readonly pageSize?: () => number;
  readonly loop?: boolean;
  /** Choosing follows moving, as in a list beside its detail. */
  readonly follow?: boolean;
  /** Typing finds a row. Off where typing goes into a field. */
  readonly typing?: boolean;
}

/**
 * One row of many has the attention, while the focus stays where it is. Rows can come and go as the list scrolls,
 * and a screen reader still knows where it is, from `aria-activedescendant`.
 */
export function useListbox(options: ListboxOptions) {
  const id = useId();
  const { selected, count } = options;
  const [active, setActive] = useState(selected);
  const typeahead = useRef(createTypeahead()).current;
  // Rows can disappear while one of them is active.
  if (active >= count) setActive(count - 1);
  const latest = useLatest(() => options);
  // The attention goes where the choice went, also when someone else chose.
  const [was, setWas] = useState(selected);
  if (was !== selected) {
    setWas(selected);
    setActive(selected);
  }

  const go = (index: number) => {
    if (index < 0) return;
    setActive(index);
    const now = latest();
    now.reveal(index);
    if (now.follow && index !== now.selected && !now.isDisabled?.(index)) now.onSelect(index);
  };
  const choose = (index: number) => {
    const now = latest();
    if (index >= 0 && index < now.count && !now.isDisabled?.(index)) now.onSelect(index);
  };
  /** True when the key was for the list. */
  const onKey = (e: KeyboardEvent): boolean => {
    const { isDisabled, loop = false, typing = true, pageSize, labelOf } = options;
    const items = { count, labelOf, ...(isDisabled && { isDisabled }) };
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const next = typing || (e.key !== "Home" && e.key !== "End") ? moveTo(items, active, e.key, { loop, page: pageSize?.() ?? 10 }) : null;
    if (next !== null) go(next);
    else if (e.key === "Enter" || (e.key === " " && typing && !typeahead.active())) choose(active);
    else if (typing && isTyping(e)) go(typeahead.find(e.key, items, active));
    else return false;
    e.preventDefault();
    return true;
  };
  const rowId = (index: number) => `${id}r${index}`;
  return {
    active, setActive: go,
    /** Puts the attention on a row without moving the view. */
    start: (index: number) => setActive(index), clear: () => setActive(-1), onKey, choose, rowId,
    listProps: { id: `${id}l`, role: "listbox" } as const,
    /** For what has the focus: the list, or the field above it. */
    focusProps: { "aria-activedescendant": active >= 0 && active < count ? rowId(active) : undefined },
    /** Coming in by keyboard with nothing chosen: start at the first row, without choosing it. */
    onFocus(e: FocusEvent<HTMLElement>) {
      if (e.target !== e.currentTarget || active >= 0 || !e.currentTarget.matches(":focus-visible")) return;
      const { isDisabled } = options;
      setActive(nearest({ count, ...(isDisabled && { isDisabled }) }, 0, 1));
    },
    rowProps: (index: number) =>
      ({
        id: rowId(index),
        role: "option",
        "aria-selected": index === selected,
        "aria-disabled": options.isDisabled?.(index) || undefined,
        "aria-setsize": count,
        "aria-posinset": index + 1,
        "data-active": index === active || undefined,
      }) as const,
  };
}
