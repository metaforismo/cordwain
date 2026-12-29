import { memo, useDeferredValue, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { isRtl, useLatest } from "../logic/dom";
import { useDrag } from "../logic/drag";
import { useCoarse } from "../logic/media";
import { arrange, nextSort, textOf, useGrid, useMarked, type Filters, type Sort } from "../logic/table";
import { useVirtual } from "../logic/virtual";
import { Checkbox } from "./checkbox";
import { DownIcon, FilterIcon, UpIcon } from "./icons";
import { focusRing, hidden, sewn } from "./look";
import { Popover } from "./popover";
import { cellOf, isEnd, type Column } from "./table";
import { SearchField } from "./text-field";
import { Button } from "./button";

export interface DataTableProps<T> extends Classes {
  readonly label: string;
  readonly columns: readonly Column<T>[];
  readonly rows: readonly T[];
  readonly rowKey: (row: T) => string;
  /** The name of a row, for its checkbox. Default: the text of the first column. */
  readonly rowLabel?: (row: T) => string;
  /** Words to look for in all columns. */
  readonly query?: string;
  /** How it is sorted, when you keep that yourself. */
  readonly sorts?: readonly Sort[];
  /** Told the new order. */
  readonly onSortsChange?: (sorts: readonly Sort[]) => void;
  /** What it is filtered by, when you keep that yourself. */
  readonly filters?: Filters;
  /** Told the new filters. */
  readonly onFiltersChange?: (filters: Filters) => void;
  /** Keys of the chosen rows. With it every row has a box. */
  readonly selected?: ReadonlySet<string>;
  /** Told the keys of all marked rows. */
  readonly onSelectedChange?: (marked: ReadonlySet<string>) => void;
  /** Enter, or a press on a row. */
  readonly onOpen?: (row: T) => void;
  /** In pixels, the same for all. */
  readonly rowHeight?: number;
  /** Shown when there is nothing at all, or nothing that fits. */
  readonly empty?: ReactNode;
}

const BOX = 42;
const LEAST = 56;
const FREE = 130;
const lastWhere = <T,>(items: readonly T[], test: (item: T) => boolean) => items.reduce((found, item, i) => (test(item) ? i : found), -1);
const none: ReadonlySet<string> = new Set();

const cell = baseStyle({ display: "flex", alignItems: "center", minW: 0, px: 12, bg: "inherit", outlineOffset: -2 });
const pinned = baseStyle({ position: "sticky", z: 1 });
const heading = baseStyle({ display: "flex", alignItems: "center", gap: 4, grow: 1, alignSelf: "stretch", minW: 0, m: 0, p: 0, border: 0, bg: "transparent", font: "inherit", text: "label", textAlign: "start" });
/** In a narrow place two pinned sides would leave nothing in between. */
const pinnedEnd = baseStyle({ position: { default: "relative", "@>=520": "sticky" }, z: 1 });
/** The box as wide as its column, whose middle is where the finger goes. */
const boxCell = baseStyle({ display: "grid", placeItems: "center", px: 0 });

/** Thousands of rows to sort, filter, mark and open. One stop for Tab, and the arrow keys go from cell to cell. */
export function DataTable<T>(props: DataTableProps<T>) {
  const { label, rows, rowKey, query = "", selected: marked = none, onSelectedChange, onOpen, empty, className, style } = props;
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const coarse = useCoarse();
  const height = props.rowHeight ?? (coarse ? 48 : 38);
  const top = coarse ? 44 : 36;
  const [ownSorts, setOwnSorts] = useState<readonly Sort[]>([]);
  const [ownFilters, setOwnFilters] = useState<Filters>({});
  const sorts = props.sorts ?? ownSorts;
  const filters = props.filters ?? ownFilters;
  const setSorts = (next: readonly Sort[]) => {
    setOwnSorts(next);
    props.onSortsChange?.(next);
  };
  const setFilters = useLatest((next: Filters) => {
    setOwnFilters(next);
    props.onFiltersChange?.(next);
  });
  const [open, setOpen] = useState<string | null>(null);
  const boxes = onSelectedChange !== undefined;

  // What stays at the start comes first, what stays at the end last.
  const columns = useMemo(() => {
    const of = (where: Column<T>["pinned"]) => props.columns.filter((c) => c.pinned === where);
    return [...of("start"), ...of(undefined), ...of("end")];
  }, [props.columns]);
  const ends = useMemo(() => columns.map((c) => isEnd(c, rows)), [columns, rows]);
  // Typing stays quick: the rows follow when there is time.
  const late = useDeferredValue(query);
  const lateFilters = useDeferredValue(filters);
  const shown = useMemo(() => arrange(rows, columns, sorts, lateFilters, late), [rows, columns, sorts, lateFilters, late]);
  const keys = useMemo(() => shown.map(rowKey), [shown, rowKey]);
  const marks = useMarked(keys, marked, onSelectedChange ?? (() => undefined));

  /** Widths people gave by hand. Until then a column without one shares what is left. */
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({});
  const plan = useMemo(() => {
    const free = columns.map((c) => c.width === undefined && !c.pinned && widths[c.id] === undefined);
    if (!free.includes(true)) {
      const last = lastWhere(columns, (c) => !c.pinned);
      if (last >= 0) free[last] = true;
    }
    const width = (c: Column<T>) => widths[c.id] ?? c.width ?? c.min ?? FREE;
    const lead = boxes ? [`${BOX}px`] : [];
    const names = columns.map((_, i) => `var(--w${i})`);
    const vars: Record<string, string> = { "--cols": [...lead, ...names.map((n, i) => (free[i] ? `minmax(${n},1fr)` : n))].join(" "), "--sum": `calc(${[...lead, ...names, "0px"].join(" + ")})` };
    columns.forEach((c, i) => {
      vars[`--w${i}`] = `${width(c)}px`;
    });
    const place = columns.map((c, i): CSSProperties | undefined => {
      if (c.pinned === "start") return { insetInlineStart: `calc(${[...lead, ...names.slice(0, i), "0px"].join(" + ")})` };
      return c.pinned === "end" ? { insetInlineEnd: `calc(${[...names.slice(i + 1), "0px"].join(" + ")})` } : undefined;
    });
    return { vars, place, lastStart: lastWhere(columns, (c) => c.pinned === "start"), firstEnd: columns.findIndex((c) => c.pinned === "end") };
  }, [columns, widths, boxes]);

  const view = useVirtual({ count: shown.length, size: height, scroller, padding: top, after: 0, overscan: 320 });
  const headers = () => [...(head.current?.querySelectorAll<HTMLElement>("[role=columnheader]") ?? [])];
  const at = (column: number) => column - Number(boxes);
  const grid = useGrid(id, {
    rows: shown.length,
    columns: columns.length + Number(boxes),
    page: () => Math.max(1, Math.floor(((scroller.current?.clientHeight ?? 0) - top) / height) - 1),
    reveal: (row, column) => {
      if (row >= 0) view.reveal(row);
      const el = scroller.current;
      const all = headers();
      const cell = all[column]?.getBoundingClientRect();
      const col = columns[at(column)];
      if (!el || !cell || !col || (col.pinned && getComputedStyle(all[column]!).position === "sticky")) return;
      const box = el.getBoundingClientRect();
      // What is pinned lies over the rest, so the room in between is what counts.
      let [left, right] = [box.left, box.left + el.clientWidth];
      const rtl = isRtl(el);
      all.forEach((h, i) => {
        const where = i < Number(boxes) ? "start" : columns[at(i)]?.pinned;
        if (!where || getComputedStyle(h).position !== "sticky") return;
        const w = h.getBoundingClientRect().width;
        if ((where === "start") !== rtl) left += w;
        else right -= w;
      });
      if (cell.left < left) el.scrollLeft -= left - cell.left;
      else if (cell.right > right) el.scrollLeft += Math.min(cell.right - right, cell.left - left);
    },
    onMark: boxes ? marks.mark : undefined,
    onMarkAll: boxes ? marks.markAll : undefined,
    onEnter: (row, column, e) => {
      const target = document.getElementById(grid.cellId(row, column))?.querySelector<HTMLElement>(row < 0 ? "input" : "a[href],button,input,select,textarea");
      const col = columns[at(column)];
      if (row < 0) {
        if (!col) marks.markAll();
        else if (col.sortable !== false) setSorts(nextSort(sorts, col.id, e.shiftKey));
      } else if (!col) marks.mark(row, e.shiftKey);
      else if (target) target.focus();
      else if (e.key === "Enter" && shown[row]) onOpen?.(shown[row]);
    },
    onOther: (row, column, e) => {
      const col = columns[at(column)];
      if (row >= 0 || !col || !e.altKey) return false;
      if (e.key === "ArrowDown" && col.filter) setOpen(col.id);
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const all = measured();
        all[col.id] = Math.max(col.min ?? LEAST, all[col.id]! + (e.key === (isRtl(scroller.current) ? "ArrowLeft" : "ArrowRight") ? 16 : -16));
        setWidths(all);
      } else return false;
      return true;
    },
  });

  const { ref: _, ...gridProps } = grid.gridProps;

  /** From the first change on, every column keeps the width it has, so that only one of them moves. */
  const measured = (): Record<string, number> => Object.fromEntries(headers().slice(Number(boxes)).map((el, i) => [columns[i]!.id, Math.round(el.getBoundingClientRect().width)]));
  const resized = useRef<Record<string, number>>({});
  const resize = {
    start: () => {
      resized.current = measured();
      const el = scroller.current!;
      for (const [i, c] of columns.entries()) el.style.setProperty(`--w${i}`, `${resized.current[c.id]}px`);
    },
    // Only a variable changes on the way. Nothing is drawn by React.
    to: (i: number, by: number) => {
      const c = columns[i]!;
      const width = Math.max(c.min ?? LEAST, Math.round(resized.current[c.id]! + by * (isRtl(scroller.current) !== (c.pinned === "end") ? -1 : 1)));
      scroller.current?.style.setProperty(`--w${i}`, `${width}px`);
      return width;
    },
    end: (i: number, width: number) => setWidths({ ...resized.current, [columns[i]!.id]: width }),
    /** As wide as the widest that is drawn. */
    fit: (i: number) => {
      const all = measured();
      const cells = scroller.current?.querySelectorAll<HTMLElement>(`[data-col="${i}"] > *`) ?? [];
      const widest = Math.max(0, ...[...cells].map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().width;
      }));
      setWidths({ ...all, [columns[i]!.id]: Math.max(columns[i]!.min ?? LEAST, Math.ceil(widest) + 26 + (columns[i]!.filter ? 26 : 0)) });
    },
  };
  // The variables belong to React again once a width is set.
  useLayoutEffect(() => {
    for (const [name, value] of Object.entries(plan.vars)) scroller.current?.style.setProperty(name, value);
  }, [plan]);

  const act = useLatest((row: number, column: number, e: MouseEvent) => {
    const inside = (e.target as Element).closest("a,button,input,label,select,textarea");
    grid.go(row, column, false);
    if (inside && inside !== e.currentTarget) return;
    if (boxes && (e.shiftKey || e.metaKey || e.ctrlKey)) marks.mark(row, e.shiftKey);
    else if (shown[row] && !getSelection()?.toString()) onOpen?.(shown[row]);
  });
  const rowLabel = props.rowLabel ?? ((row: T) => textOf(columns[0]?.value(row)));
  const range = Array.from({ length: Math.max(0, view.end - view.start) }, (_, i) => view.start + i);
  // The cell the focus points to has to be there, also when it was scrolled away.
  if (grid.row >= 0 && grid.row < shown.length && (grid.row < view.start || grid.row >= view.end)) range.push(grid.row);
  const isAt = (row: number, column: number) => grid.row === row && grid.column === column;
  return (
    <div {...baseStyle({ container: true, position: "relative", display: "flex", flexDirection: "column", minH: 0, minW: 0, bg: "raised", border: "edge line", r: "lg", overflow: "hidden", color: "ink" }, { className, style })}>
      <div
        ref={(el) => {
          scroller.current = el;
          grid.grid.current = el;
        }}
        {...gridProps}
        aria-label={label}
        aria-rowcount={shown.length + 1}
        aria-colcount={columns.length + Number(boxes)}
        aria-multiselectable={boxes || undefined}
        aria-busy={late !== query || lateFilters !== filters || undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          const x = Math.abs(el.scrollLeft);
          el.style.setProperty("--start-edge", x > 1 ? "var(--edge-line)" : "transparent");
          el.style.setProperty("--end-edge", x < el.scrollWidth - el.clientWidth - 1 ? "var(--edge-line)" : "transparent");
        }}
        {...baseStyle({ position: "relative", grow: 1, minH: 0, overflow: "auto", overscrollBehavior: "contain", outline: "none", "--ring": { default: "transparent", focus: "$focus" }, "--edge-line": "$line-strong", "--start-edge": "transparent", "--end-edge": "$line-strong", text: "body" })}
      >
        <div {...baseStyle({ position: "relative", w: "var(--sum)", minW: "100%" })}>
          <div ref={head} role="row" aria-rowindex={1} {...baseStyle({ position: "sticky", top: 0, z: 3, display: "grid", columns: "var(--cols)", rows: "minmax(0,1fr)", h: top, bg: "raised", borderB: "hairline line-strong" })}>
            {boxes && (
              <div role="columnheader" id={grid.cellId(-1, 0)} aria-colindex={1} {...baseStyle(cell, pinned, boxCell, { start: 0, outline: isAt(-1, 0) ? "2px var(--ring)" : "none" })}>
                <Checkbox tabIndex={-1} aria-label="All rows" checked={marks.all} mixed={marks.some} onChange={marks.markAll} />
              </div>
            )}
            {columns.map((c, i) => (
              <Header
                key={c.id} column={c} index={i} id={grid.cellId(-1, i + Number(boxes))} colindex={i + 1 + Number(boxes)} end={ends[i]!} rows={rows}
                sort={sorts.findIndex((s) => s.id === c.id)} sorts={sorts} filters={filters} onFilters={setFilters}
                open={open === c.id}
                onOpen={(on) => {
                  setOpen(on ? c.id : null);
                  // The panel gives the focus back to its button, which is not a stop of its own: the grid is.
                  if (!on) queueMicrotask(() => head.current?.contains(document.activeElement) && grid.grid.current?.focus({ preventScroll: true }));
                }}
                onSort={(more) => {
                  grid.go(-1, i + Number(boxes), false);
                  setSorts(nextSort(sorts, c.id, more));
                }}
                resize={resize} place={plan.place[i]} edge={i === plan.lastStart ? "start" : i === plan.firstEnd ? "end" : null} active={isAt(-1, i + Number(boxes))}
              />
            ))}
          </div>
          <div role="rowgroup" {...baseStyle({ position: "relative", h: view.total })}>
            {range.map((i) => (
              <Row
                key={keys[i]} row={shown[i]!} index={i} top={view.top(i)} height={height} id={id} columns={columns} ends={ends} plan={plan} boxes={boxes} marked={boxes ? marked.has(keys[i]!) : undefined}
                name={boxes ? rowLabel(shown[i]!) : ""} active={grid.row === i ? grid.column : -1} opens={onOpen !== undefined} act={act} mark={marks.mark}
              />
            ))}
          </div>
        </div>
      </div>
      {!shown.length && <div {...baseStyle({ position: "absolute", insetX: 0, bottom: 0, top, display: "grid", placeItems: "center", overflow: "auto", color: "ink-tertiary", p: 20, textAlign: "center" })}>{empty ?? (rows.length ? "No row fits." : "Nothing here yet.")}</div>}
      <div role="status" {...hidden}>{shown.length === rows.length ? "" : `${shown.length.toLocaleString()} of ${rows.length.toLocaleString()} rows`}</div>
    </div>
  );
}

interface Plan {
  readonly place: readonly (CSSProperties | undefined)[];
  readonly lastStart: number;
  readonly firstEnd: number;
}
interface RowProps<T> {
  readonly row: T;
  readonly index: number;
  readonly top: number;
  readonly height: number;
  readonly id: string;
  readonly columns: readonly Column<T>[];
  readonly ends: readonly boolean[];
  readonly plan: Plan;
  readonly boxes: boolean;
  readonly marked: boolean | undefined;
  readonly name: string;
  readonly active: number;
  readonly opens: boolean;
  readonly act: (row: number, column: number, e: MouseEvent) => void;
  readonly mark: (row: number, range: boolean) => void;
}
function RowOf<T>({ row, index, top, height, id, columns, ends, plan, boxes, marked, name, active, opens, act, mark }: RowProps<T>) {
  const lead = Number(boxes);
  const range = useRef(false);
  return (
    <div
      role="row" aria-rowindex={index + 2} aria-selected={marked}
      {...baseStyle({ position: "absolute", top: 0, insetX: 0, display: "grid", columns: "var(--cols)", rows: "minmax(0,1fr)", h: height, translate: `0 ${top}px`, borderB: "line", bg: { default: "raised", hover: "control", selected: "selected" }, cursor: opens ? "pointer" : "default", contain: "layout style" })}
    >
      {boxes && (
        <div role="gridcell" id={`${id}c${index}-0`} aria-colindex={1} onClick={(e) => { range.current = e.shiftKey; act(index, 0, e); }} {...baseStyle(cell, pinned, boxCell, { start: 0, outline: active === 0 ? "2px var(--ring)" : "none" })}>
          <Checkbox tabIndex={-1} aria-label={`Select ${name}`} checked={marked ?? false} onChange={() => mark(index, range.current)} />
        </div>
      )}
      {columns.map((c, i) => (
        <div
          key={c.id} role="gridcell" id={`${id}c${index}-${i + lead}`} data-col={i} aria-colindex={i + 1 + lead} onClick={(e) => act(index, i + lead, e)}
          {...baseStyle(cell, c.pinned === "end" ? pinnedEnd : c.pinned && pinned, ends[i] && { justifyContent: "flex-end", fontVariantNumeric: "tabular-nums" }, i === plan.lastStart && { borderE: "1px solid var(--start-edge)" }, i === plan.firstEnd && { borderS: "1px solid var(--end-edge)" }, { outline: active === i + lead ? "2px var(--ring)" : "none" }, plan.place[i] && { style: plan.place[i] })}
        >
          <span {...baseStyle({ truncate: true, minW: 0 })}>{cellOf(c, row)}</span>
        </div>
      ))}
    </div>
  );
}
const Row = memo(RowOf) as typeof RowOf;

interface Resize {
  start(): void;
  to(index: number, by: number): number;
  end(index: number, width: number): void;
  fit(index: number): void;
}
function Header<T>({ column: c, index, id, colindex, end, rows, sort, sorts, filters, onFilters, open, onOpen, onSort, resize, place, edge, active }: {
  readonly column: Column<T>;
  readonly index: number;
  readonly id: string;
  readonly colindex: number;
  readonly end: boolean;
  readonly rows: readonly T[];
  readonly sort: number;
  readonly sorts: readonly Sort[];
  readonly filters: Filters;
  readonly onFilters: (filters: Filters) => void;
  readonly open: boolean;
  readonly onOpen: (open: boolean) => void;
  readonly onSort: (more: boolean) => void;
  readonly resize: Resize;
  readonly place: CSSProperties | undefined;
  readonly edge: "start" | "end" | null;
  readonly active: boolean;
}) {
  const by = sorts[sort];
  const sortable = c.sortable !== false;
  const filtered = (filters[c.id]?.length ?? 0) > 0;
  const width = useRef(0);
  const drag = useDrag({
    onStart: (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      resize.start();
      width.current = resize.to(index, 0);
    },
    onMove: ({ dx }) => {
      width.current = resize.to(index, dx);
    },
    onEnd: ({ cancelled }) => resize.end(index, cancelled ? resize.to(index, 0) : width.current),
  });
  const Arrow = by?.down ? DownIcon : UpIcon;
  return (
    <div
      role="columnheader" id={id} data-group="" data-col={index} aria-colindex={colindex} aria-sort={by ? (by.down ? "descending" : "ascending") : undefined}
      aria-keyshortcuts={c.filter ? "Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight" : "Alt+ArrowLeft Alt+ArrowRight"}
      {...baseStyle(cell, c.pinned === "end" ? pinnedEnd : c.pinned ? pinned : { position: "relative" }, end && { flexDirection: "row-reverse" }, edge === "start" && { borderE: "1px solid var(--start-edge)" }, edge === "end" && { borderS: "1px solid var(--end-edge)" }, { gap: 2, px: 12, outline: active ? "2px var(--ring)" : "none" }, place && { style: place })}
    >
      {sortable ? (
        <button type="button" tabIndex={-1} onPointerDown={(e) => e.pointerType === "mouse" && e.preventDefault()} onClick={(e) => onSort(e.shiftKey)} {...baseStyle(heading, { flexDirection: end ? "row-reverse" : "row", color: by ? "ink" : { default: "ink-secondary", hover: "ink" }, cursor: "pointer" })}>
          <span {...baseStyle({ truncate: true })}>{c.header}</span>
          <span aria-hidden="true" {...baseStyle({ display: "inline-flex", alignItems: "center", shrink: 0, opacity: by ? 1 : { default: 0, groupHover: 0.45 }, transition: "opacity", duration: "press" })}><Arrow size={12} />{by && sorts.length > 1 && <span {...baseStyle({ text: "caption" })}>{sort + 1}</span>}</span>
        </button>
      ) : (
        <div {...baseStyle(heading, { flexDirection: end ? "row-reverse" : "row", color: "ink-secondary" })}><span {...baseStyle({ truncate: true })}>{c.header}</span></div>
      )}
      {c.filter && (
        <Popover
          label={`Filter ${c.header}`} open={open} onOpenChange={onOpen} placement={{ align: end ? "end" : "start", gap: 6 }}
          trigger={(p) => (
            <button {...p} type="button" tabIndex={-1} aria-label={filtered ? `Filter ${c.header}, on` : `Filter ${c.header}`} {...baseStyle(focusRing, { position: "relative", display: "grid", placeItems: "center", size: 24, shrink: 0, m: 0, p: 0, border: 0, r: "xs", bg: { default: filtered ? "selected" : "transparent", hover: "control", open: "control" }, color: filtered ? "accent-ink" : "ink-tertiary", opacity: filtered || open ? 1 : { default: 0, groupHover: 1, touch: 1, focus: 1 }, cursor: "pointer", "::before": { content: '""', position: "absolute", inset: { default: -3, touch: -10 } } })}>
              <FilterIcon size={14} />
            </button>
          )}
        >
          {(close) => <Filter column={c} rows={rows} value={filters[c.id]} onChange={(v) => onFilters(v.length ? { ...filters, [c.id]: v } : Object.fromEntries(Object.entries(filters).filter(([k]) => k !== c.id)))} close={close} />}
        </Popover>
      )}
      {by && <span aria-hidden="true" {...baseStyle(sewn, { position: "absolute", insetX: 12, bottom: 0, h: "$width-seam", pointerEvents: "none" })} />}
      <span
        aria-hidden="true" onPointerDown={drag.onPointerDown} onDoubleClick={() => resize.fit(index)}
        {...baseStyle({ position: "absolute", insetY: 0, end: c.pinned === "end" ? "auto" : 0, start: c.pinned === "end" ? 0 : "auto", w: { default: 9, touch: 20 }, cursor: "col-resize", touchAction: "none", z: 1, "::after": { content: '""', position: "absolute", insetY: 8, end: c.pinned === "end" ? "auto" : 0, start: c.pinned === "end" ? 0 : "auto", w: "$width-edge", bg: { default: "line", groupHover: "line-strong" } } })}
      />
    </div>
  );
}

/** Few enough to be read one by one. */
const MOST = 200;
function Filter<T>({ column, rows, value, onChange, close }: { readonly column: Column<T>; readonly rows: readonly T[]; readonly value: string | readonly string[] | undefined; readonly onChange: (value: string | readonly string[]) => void; readonly close: () => void }) {
  const choices = useMemo(() => {
    if (column.filter !== "choice") return [];
    const count = new Map<string, number>();
    for (const row of rows) {
      const text = textOf(column.value(row));
      count.set(text, (count.get(text) ?? 0) + 1);
    }
    return [...count].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).slice(0, MOST);
  }, [column, rows]);
  if (column.filter === "text") return <div onKeyDown={(e: KeyboardEvent) => e.key === "Enter" && close()}><SearchField label={column.header} value={typeof value === "string" ? value : ""} onChange={onChange} placeholder="Contains" {...baseStyle({ w: 220 })} /></div>;
  const on = new Set(typeof value === "string" ? [] : value);
  return (
    <div {...baseStyle({ display: "grid", gap: 10, w: 220 })}>
      <div role="group" aria-label={column.header} {...baseStyle({ display: "grid", gap: 2, maxH: 260, overflowY: "auto", overscrollBehavior: "contain", m: -4, p: 4 })}>
        {choices.map(([text, n]) => (
          <div key={text} {...baseStyle({ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 })}>
            <Checkbox checked={on.has(text)} onChange={(yes) => onChange(choices.map(([t]) => t).filter((t) => (t === text ? yes : on.has(t))))}>{text || "Empty"}</Checkbox>
            <span aria-hidden="true" {...baseStyle({ text: "caption", color: "ink-tertiary", fontVariantNumeric: "tabular-nums" })}>{n.toLocaleString()}</span>
          </div>
        ))}
      </div>
      <Button size="sm" disabled={!on.size} onClick={() => onChange([])}>Show all</Button>
    </div>
  );
}
