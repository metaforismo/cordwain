import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { textOf, type TableColumn } from "../logic/table";
import { focusRing, hidden } from "./look";

export interface Column<T> extends TableColumn<T> {
  /** What a cell shows. Default: its value, written as this language writes it. */
  readonly cell?: (row: T) => ReactNode;
  /** In pixels. Without one it shares the room that is left. */
  readonly width?: number;
  readonly min?: number;
  /** Numbers stand under each other at the end. Default: when the value is a number. */
  readonly end?: boolean;
  /** Stays in sight when the table scrolls sideways. */
  readonly pinned?: "start" | "end";
}
export interface TableProps<T> extends Classes {
  readonly label: string;
  /** Hides the name from the eye when a heading says it already. */
  readonly hideLabel?: boolean;
  readonly columns: readonly Column<T>[];
  readonly rows: readonly T[];
  readonly rowKey: (row: T) => string;
  /** The last line: a sum for each column that has one. */
  readonly sums?: Readonly<Record<string, ReactNode>>;
  readonly empty?: ReactNode;
}

export const isEnd = <T,>(column: Column<T>, rows: readonly T[]): boolean => column.end ?? typeof (rows.length ? column.value(rows[0]!) : null) === "number";
export const cellOf = <T,>(column: Column<T>, row: T): ReactNode => (column.cell ? column.cell(row) : textOf(column.value(row)));

/** Facts in rows and columns, to be read. For sorting, choosing and thousands of rows there is `DataTable`. */
export function Table<T>({ label, hideLabel = false, columns, rows, rowKey, sums, empty = "Nothing here yet.", className, style }: TableProps<T>) {
  const line = baseStyle({ px: 12, py: 10, textAlign: "start", verticalAlign: "top", borderB: "line", overflowWrap: "break-word" });
  const number = baseStyle({ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" });
  return (
    // It can be wider than the page, and then the arrow keys have to reach it.
    <div role="region" aria-label={label} tabIndex={0} {...baseStyle(focusRing, { overflowX: "auto", minW: 0, r: "sm" }, { className, style })}>
      <table {...baseStyle({ w: "100%", borderCollapse: "collapse", text: "body", color: "ink" })}>
        <caption {...(hideLabel ? hidden : baseStyle({ textAlign: "start", text: "strong", px: 12, pb: 8 }))}>{label}</caption>
        <thead>
          <tr>{columns.map((c) => <th key={c.id} scope="col" {...baseStyle(line, isEnd(c, rows) && number, { text: "label", color: "ink-secondary", borderB: "hairline line-strong", w: c.width, verticalAlign: "bottom" })}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c, i) => (i === 0 ? <th key={c.id} scope="row" {...baseStyle(line, { fontWeight: 560 })}>{cellOf(c, row)}</th> : <td key={c.id} {...baseStyle(line, isEnd(c, rows) && number)}>{cellOf(c, row)}</td>))}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={columns.length} {...baseStyle({ p: 24, textAlign: "center", color: "ink-tertiary" })}>{empty}</td></tr>}
        </tbody>
        {sums && rows.length > 0 && (
          <tfoot>
            <tr>{columns.map((c, i) => (i === 0 ? <th key={c.id} scope="row" {...baseStyle(line, { fontWeight: 600, borderB: "none" })}>{sums[c.id] ?? "Total"}</th> : <td key={c.id} {...baseStyle(line, number, { fontWeight: 600, borderB: "none" }, !isEnd(c, rows) && { textAlign: "start" })}>{sums[c.id]}</td>))}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
