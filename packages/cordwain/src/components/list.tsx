import { useCallback, useRef, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { baseStyle, type Classes } from "../style";
import { useListbox } from "../logic/listbox";
import { useCoarse } from "../logic/media";
import { useTree, type TreeNode } from "../logic/tree";
import { useVirtual } from "../logic/virtual";
import { EndIcon } from "./icons";
import { row } from "./look";

/** Below this many rows all of them are drawn, so the browser's own search finds them. */
const DRAW_ALL = 150;

const box = baseStyle({
  position: "relative", minH: 0, overflowX: "hidden", overflowY: "auto", overscrollBehavior: "contain", outline: "none", contain: "content",
  "--ring": { default: "transparent", focus: "$focus" },
});
const holder = baseStyle({ position: "relative", mx: 4 });
const placed = baseStyle({ position: "absolute", top: 0, insetX: 0, w: "auto", contain: "layout style", py: 0, minH: 0, whiteSpace: "nowrap", scrollMarginBlock: 0 });
const PADDING = 4;

/** Only the rows in sight, for content of your own. No selection, no keys: for those there is `List`. */
export function VirtualList({ count, rowHeight, render, label, className, style }: {
  /** How many rows there are. */
  readonly count: number;
  /** In pixels, for all or for each row. */
  readonly rowHeight: number | ((index: number) => number);
  /** Draws one row. */
  readonly render: (index: number) => ReactNode;
  readonly label: string;
} & Classes) {
  const scroller = useRef<HTMLDivElement>(null);
  const rows = useVirtual({ count, size: rowHeight, scroller });
  return (
    <div ref={scroller} role="list" aria-label={label} tabIndex={0} {...baseStyle(box, { outline: { focus: "2px focus" }, outlineOffset: -2 }, { className, style })}>
      <div role="presentation" {...baseStyle({ position: "relative", h: rows.total })}>
        {range(rows.start, rows.end).map((i) => (
          <div key={i} role="listitem" aria-setsize={count} aria-posinset={i + 1} {...baseStyle({ position: "absolute", top: 0, insetX: 0, contain: "layout style", h: rows.height(i), translate: `0 ${rows.top(i)}px` })}>{render(i)}</div>
        ))}
      </div>
    </div>
  );
}
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

export interface ListProps<T> extends Classes {
  readonly label: string;
  readonly items: readonly T[];
  /** What makes an item this item and no other. */
  readonly itemKey: (item: T) => string;
  /** Plain text of a row: its name, and what typing looks for. */
  readonly itemLabel: (item: T) => string;
  /** Items that cannot be chosen. */
  readonly isDisabled?: (item: T) => boolean;
  /** Key of the chosen row. */
  readonly selected: string | null;
  readonly onSelect: (item: T) => void;
  /** Moving chooses at once. Default true. Without it, Enter or a click chooses. */
  readonly follow?: boolean;
  /** What a row shows. Default: its label. */
  readonly render?: (item: T, state: { readonly selected: boolean; readonly active: boolean }) => ReactNode;
  /** In pixels, the same for all. */
  readonly rowHeight?: number;
  /** Shown when there is nothing. */
  readonly empty?: ReactNode;
}

/** Rows to choose one from. Arrow keys move, typing finds, and ten thousand rows cost as much as twenty. */
export function List<T>({ label, items, itemKey, itemLabel, isDisabled, selected, onSelect, follow = true, render, rowHeight, empty, className, style }: ListProps<T>) {
  const scroller = useRef<HTMLDivElement>(null);
  const coarse = useCoarse();
  const height = rowHeight ?? (coarse ? 44 : 32);
  const rows = useVirtual({ count: items.length, size: height, scroller, padding: PADDING, overscan: items.length <= DRAW_ALL ? Infinity : 240 });
  const list = useListbox({
    count: items.length,
    labelOf: (i) => itemLabel(items[i]!),
    selected: selected === null ? -1 : items.findIndex((item) => itemKey(item) === selected),
    onSelect: (i) => onSelect(items[i]!),
    reveal: rows.reveal,
    pageSize: () => Math.max(1, Math.floor((scroller.current?.clientHeight ?? 0) / height) - 1),
    follow,
    ...(isDisabled && { isDisabled: (i: number) => isDisabled(items[i]!) }),
  });
  if (!items.length && empty !== undefined) return <div {...baseStyle(box, { contain: "none", display: "grid", alignContent: "center" }, { className, style })}>{empty}</div>;
  // The active row is always there, also when it was scrolled away: it is what the focus points to.
  const extra = list.active >= 0 && (list.active < rows.start || list.active >= rows.end) ? [list.active] : [];
  return (
    <div ref={scroller} {...list.listProps} {...list.focusProps} onFocus={list.onFocus} onKeyDown={(e: KeyboardEvent) => list.onKey(e)} aria-label={label} tabIndex={0} {...baseStyle(box, { py: PADDING }, { className, style })}>
      <div role="presentation" {...baseStyle(holder, { h: rows.total })}>
        {[...range(rows.start, Math.min(rows.end, items.length)), ...extra].map((i) => {
          const item = items[i]!;
          const state = list.rowProps(i);
          const [isSelected, isActive] = [state["aria-selected"], i === list.active];
          return (
            <div
              key={itemKey(item)}
              {...state}
              onClick={() => { list.setActive(i); list.choose(i); }}
              {...baseStyle(row, placed, { h: height, translate: `0 ${rows.top(i)}px`, bg: { default: "transparent", hover: "control", selected: "selected" }, borderS: { selected: { forcedColors: "4px thread" } }, color: { default: "ink", disabled: "ink-tertiary" }, outline: isActive ? "2px var(--ring)" : "none", outlineOffset: -2 })}
            >
              {render ? render(item, { selected: isSelected, active: isActive }) : <span {...baseStyle({ truncate: true })}>{itemLabel(item)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface TreeProps<T extends TreeNode> extends Classes {
  readonly label: string;
  /** The outermost rows, each with its `children`. */
  readonly nodes: readonly T[];
  /** The ids of the rows that are open. */
  readonly expanded: ReadonlySet<string>;
  /** Told the ids of all open rows. */
  readonly onExpandedChange: (expanded: ReadonlySet<string>) => void;
  readonly selected: string | null;
  readonly onSelect: (node: T) => void;
  /** Draws a row. Default: its label. */
  readonly render?: (node: T) => ReactNode;
  /** The row under the pointer, null when it leaves. */
  readonly onHover?: (node: T | null) => void;
  /** In pixels, the same for all. */
  readonly rowHeight?: number;
}

/** Rows inside rows. The arrow keys also open and close, and only what is in sight is drawn. */
export function Tree<T extends TreeNode>({ label, nodes, expanded, onExpandedChange, selected, onSelect, render, onHover, rowHeight, className, style }: TreeProps<T>) {
  const scroller = useRef<HTMLDivElement>(null);
  const coarse = useCoarse();
  const height = rowHeight ?? (coarse ? 44 : 28);
  // The rows need the reveal of a view that needs the number of rows.
  const reveal = useRef<(index: number) => void>(() => undefined);
  const tree = useTree({
    nodes, expanded, onExpandedChange, selected, onSelect,
    reveal: useCallback((i: number) => reveal.current(i), []),
    pageSize: () => Math.max(1, Math.floor((scroller.current?.clientHeight ?? 0) / height) - 1),
  });
  const { rows } = tree;
  const view = useVirtual({ count: rows.length, size: height, scroller, padding: PADDING, overscan: rows.length <= DRAW_ALL ? Infinity : 240 });
  reveal.current = view.reveal;
  const hover = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const index = Number((e.target as Element).closest<HTMLElement>("[data-row]")?.dataset.row ?? -1);
    onHover?.(rows[index]?.node ?? null);
  };
  const extra = tree.active >= 0 && (tree.active < view.start || tree.active >= view.end) ? [tree.active] : [];
  const { ref: _, ...treeProps } = tree.treeProps;
  return (
    <div ref={scroller} {...treeProps} aria-label={label} onPointerOver={onHover && hover} onPointerLeave={onHover && (() => onHover(null))} {...baseStyle(box, { py: PADDING }, { className, style })}>
      <div role="presentation" {...baseStyle(holder, { h: view.total })}>
        {[...range(view.start, Math.min(view.end, rows.length)), ...extra].map((i) => {
          const { node, level, expanded: isOpen } = rows[i]!;
          return (
            <div
              key={node.id}
              data-row={i}
              {...tree.rowProps(i)}
              onClick={() => tree.choose(i)}
              {...baseStyle(row, placed, {
                gap: 4, minH: 0, h: height, ps: 4 + (level - 1) * 16, translate: `0 ${view.top(i)}px`, text: "body",
                bg: { default: "transparent", hover: "control", selected: "selected" }, borderS: { selected: { forcedColors: "4px thread" } }, color: { default: "ink-secondary", hover: "ink", selected: "ink" }, outline: i === tree.active ? "2px var(--ring)" : "none", outlineOffset: -2,
              })}
            >
              <Twist open={isOpen} onToggle={() => tree.toggle(i)} />
              {render ? render(node) : <span {...baseStyle({ truncate: true })}>{node.label}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Opens and closes without choosing. Not a stop for the keyboard: the arrow keys do it, and the row tells its state. */
const Twist = ({ open, onToggle }: { readonly open: boolean | undefined; readonly onToggle: () => void }) => (
  <span
    aria-hidden="true"
    onClick={(e) => {
      if (open === undefined) return;
      e.stopPropagation();
      onToggle();
    }}
    {...baseStyle({ display: "grid", placeItems: "center", alignSelf: "stretch", w: { default: 16, touch: 28 }, shrink: 0, color: "ink-tertiary", visibility: open === undefined ? "hidden" : undefined })}
  >
    <span {...baseStyle({ display: "grid", rotate: open ? { default: "90deg", rtl: "-90deg" } : "0deg", transition: "rotate", duration: "fast", ease: "out" })}><EndIcon size={14} /></span>
  </span>
);

/** The scroller of a list you put together yourself. */
export type ScrollerRef = RefObject<HTMLDivElement | null>;
