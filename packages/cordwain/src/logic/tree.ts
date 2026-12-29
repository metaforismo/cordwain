import { useMemo, useRef, type KeyboardEvent } from "react";
import { isRtl } from "./dom";
import { useListbox } from "./listbox";

export interface TreeNode {
  readonly id: string;
  readonly label: string;
  readonly children?: readonly TreeNode[];
}
export interface TreeRow<T extends TreeNode> {
  readonly node: T;
  readonly level: number;
  readonly parent: number;
  readonly position: number;
  readonly siblings: number;
  readonly expanded: boolean | undefined;
}

/** The rows that can be seen, from the top. A loop, not a recursion, so depth has no limit. */
export function visibleRows<T extends TreeNode>(roots: readonly T[], expanded: ReadonlySet<string>): TreeRow<T>[] {
  const rows: TreeRow<T>[] = [];
  const stack: { nodes: readonly T[]; next: number; level: number; parent: number }[] = [{ nodes: roots, next: 0, level: 1, parent: -1 }];
  while (stack.length) {
    const top = stack.at(-1)!;
    const node = top.nodes[top.next];
    if (!node) {
      stack.pop();
      continue;
    }
    top.next++;
    const children = node.children as readonly T[] | undefined;
    const isOpen = children?.length ? expanded.has(node.id) : undefined;
    rows.push({ node, level: top.level, parent: top.parent, position: top.next, siblings: top.nodes.length, expanded: isOpen });
    if (isOpen && children) stack.push({ nodes: children, next: 0, level: top.level + 1, parent: rows.length - 1 });
  }
  return rows;
}

export interface TreeOptions<T extends TreeNode> {
  readonly nodes: readonly T[];
  readonly expanded: ReadonlySet<string>;
  readonly onExpandedChange: (expanded: ReadonlySet<string>) => void;
  readonly selected: string | null;
  readonly onSelect: (node: T) => void;
  readonly reveal: (index: number) => void;
  readonly pageSize?: () => number;
}

export function useTree<T extends TreeNode>({ nodes, expanded, onExpandedChange, selected, onSelect, reveal, pageSize }: TreeOptions<T>) {
  const rows = useMemo(() => visibleRows(nodes, expanded), [nodes, expanded]);
  const tree = useRef<HTMLDivElement>(null);
  const list = useListbox({
    count: rows.length,
    labelOf: (i) => rows[i]?.node.label ?? "",
    selected: rows.findIndex((r) => r.node.id === selected),
    onSelect: (i) => rows[i] && onSelect(rows[i].node),
    follow: true,
    reveal,
    ...(pageSize && { pageSize }),
  });
  const toggle = (index: number, open?: boolean) => {
    const row = rows[index];
    if (!row || row.expanded === undefined || row.expanded === open) return;
    const next = new Set(expanded);
    if (row.expanded) {
      next.delete(row.node.id);
      // What was chosen inside is out of sight now: its parent takes over.
      for (let i = list.active; i > index; i = rows[i]!.parent) if (rows[i]!.parent === index) list.setActive(index);
    } else next.add(row.node.id);
    onExpandedChange(next);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const { active } = list;
    const row = rows[active];
    const forward = isRtl(e.currentTarget) ? "ArrowLeft" : "ArrowRight";
    if (row && (e.key === "ArrowRight" || e.key === "ArrowLeft") && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === forward) {
        if (row.expanded) list.setActive(active + 1);
        else toggle(active, true);
      } else if (row.expanded) toggle(active, false);
      else list.setActive(row.parent);
      e.preventDefault();
    } else if (e.key === "*" && row) {
      // Opens everything beside this one.
      onExpandedChange(new Set([...expanded, ...rows.filter((r) => r.parent === row.parent && r.expanded === false).map((r) => r.node.id)]));
      e.preventDefault();
    } else if (e.key === "Enter" && row?.expanded !== undefined) {
      toggle(active);
      e.preventDefault();
    } else list.onKey(e);
  };
  return {
    rows, toggle, active: list.active, choose: list.choose,
    treeProps: { ref: tree, id: list.listProps.id, role: "tree", tabIndex: 0, ...list.focusProps, onFocus: list.onFocus, onKeyDown } as const,
    rowProps: (index: number) => {
      const row = rows[index]!;
      const { id, ...state } = list.rowProps(index);
      return {
        id,
        role: "treeitem",
        "aria-level": row.level,
        "aria-setsize": row.siblings,
        "aria-posinset": row.position,
        "aria-expanded": row.expanded,
        "aria-selected": state["aria-selected"],
        "data-active": state["data-active"],
      } as const;
    },
  };
}
