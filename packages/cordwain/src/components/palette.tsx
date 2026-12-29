import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { baseStyle } from "../style";
import { useDialog } from "../logic/dialog";
import { useListbox } from "../logic/listbox";
import { useCoarse } from "../logic/media";
import { match } from "../logic/rank";
import { useVirtual } from "../logic/virtual";
import { SearchIcon } from "./icons";
import { Kbd } from "./kbd";
import { hidden, row } from "./look";
import { Marked } from "./marked";

/** Height of the name of a group. */
const HEADING = 30;

export interface Command {
  readonly id: string;
  readonly label: string;
  /** Other words that should find it. */
  readonly keywords?: string;
  /** Where it belongs: a heading over its commands, and beside them once someone is looking for something. */
  readonly group?: string;
  readonly icon?: ReactNode;
  readonly shortcut?: string;
  readonly disabled?: boolean;
  readonly run: () => void;
}
export interface CommandPaletteProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Everything that can be done. */
  readonly commands: readonly Command[];
  readonly label?: string;
  readonly placeholder?: string;
  /** Text it opens with. */
  readonly initialQuery?: string;
  readonly empty?: ReactNode;
}

/** Every command of the app, one word away. The focus stays in the field, the arrow keys move in the list. */
export function CommandPalette(props: CommandPaletteProps) {
  const dialog = useDialog({ open: props.open, onClose: props.onClose });
  if (!dialog.mounted) return null;
  return (
    <dialog
      {...dialog.dialogProps}
      {...baseStyle({
        display: { default: "none", open: "flex" }, flexDirection: "column", position: "fixed", top: "min(14dvh, 120px)", bottom: "auto", insetX: 0, mx: "auto", mt: 0, mb: 0, p: 0, w: 560, maxW: "calc(100vw - 24px)", maxH: "min(480px, 76dvh)",
        bg: "overlay", color: "ink", text: "body", textAlign: "start", border: "line-strong", r: "xl", shadow: "dialog", font: "ui", overflow: "hidden", outline: "none", z: "dialog",
        "::backdrop": { bg: "scrim" },
      })}
    >
      <h2 id={dialog.titleId} {...hidden}>{props.label ?? "Commands"}</h2>
      <Body {...props} />
    </dialog>
  );
}

function Body({ onClose, commands, placeholder = "Type a command", initialQuery = "", empty = "Nothing found.", label = "Commands" }: CommandPaletteProps) {
  const [query, setQuery] = useState(initialQuery);
  const scroller = useRef<HTMLDivElement>(null);
  const height = useCoarse() ? 44 : 34;
  const found = useMemo(() => {
    const all = commands.map((command, order) => {
      const inLabel = match(query, command.label);
      const elsewhere = inLabel ? null : match(query, `${command.keywords ?? ""} ${command.group ?? ""}`);
      return { command, order, at: inLabel?.at ?? [], score: inLabel ? inLabel.score : elsewhere ? elsewhere.score - 2000 : null };
    });
    const some = all.filter((f): f is typeof f & { score: number } => f.score !== null);
    if (query.trim()) return some.sort((a, b) => b.score - a.score || a.order - b.order);
    const groups = [...new Set(commands.map((c) => c.group))];
    return some.sort((a, b) => groups.indexOf(a.command.group) - groups.indexOf(b.command.group) || a.order - b.order);
  }, [commands, query]);
  const grouped = !query.trim();
  /** What is drawn from the top: a heading as its text, a command as its place in `found`. */
  const { lines, lineOf } = useMemo(() => {
    const lines: (string | number)[] = [];
    const lineOf = found.map(({ command }, i) => {
      if (grouped && command.group && command.group !== found[i - 1]?.command.group) lines.push(command.group);
      return lines.push(i) - 1;
    });
    return { lines, lineOf };
  }, [found, grouped]);
  const size = useCallback((line: number) => (typeof lines[line] === "string" ? HEADING : height), [lines, height]);
  const rows = useVirtual({ count: lines.length, size, scroller, padding: 6 });
  const list = useListbox({
    count: found.length,
    labelOf: (i) => found[i]?.command.label ?? "",
    isDisabled: (i) => found[i]?.command.disabled ?? false,
    selected: -1,
    typing: false,
    loop: true,
    // The first one brings its heading with it.
    reveal: (i) => {
      const line = lineOf[i] ?? -1;
      if (typeof lines[line - 1] === "string") rows.reveal(line - 1);
      rows.reveal(line);
    },
    pageSize: () => Math.max(1, Math.floor((scroller.current?.clientHeight ?? 0) / height) - 1),
    onSelect: (i) => {
      const chosen = found[i]?.command;
      // Closed first: a dialog opened by the command keeps the focus.
      onClose();
      chosen?.run();
    },
  });
  // The best answer is always ready for Enter.
  const [seen, setSeen] = useState<unknown>(null);
  if (seen !== found) {
    setSeen(found);
    list.start(0);
  }
  return (
    <>
      <div {...baseStyle({ display: "flex", alignItems: "center", gap: 10, shrink: 0, px: 14, borderB: "line", color: "ink-tertiary" })}>
        <SearchIcon />
        <input
          type="text"
          role="combobox"
          aria-expanded
          aria-haspopup="listbox"
          aria-controls={list.listProps.id}
          aria-autocomplete="list"
          aria-label={label}
          {...list.focusProps}
          data-autofocus=""
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            scroller.current?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => !e.nativeEvent.isComposing && list.onKey(e)}
          {...baseStyle({ grow: 1, minW: 0, h: { default: 44, touch: 52 }, p: 0, m: 0, border: 0, bg: "transparent", color: "ink", font: "inherit", fontSize: { default: 15, touch: 16 }, lineHeight: 22, outline: "none", "::placeholder": { color: "ink-tertiary", opacity: 1 } })}
        />
      </div>
      <div role="status" {...hidden}>{`${found.length} ${found.length === 1 ? "result" : "results"}`}</div>
      {found.length === 0 ? (
        <p {...baseStyle({ m: 0, p: 24, textAlign: "center", color: "ink-tertiary" })}>{empty}</p>
      ) : (
        <div ref={scroller} {...list.listProps} aria-label={label} tabIndex={-1} {...baseStyle({ position: "relative", minH: 0, h: rows.total + 12, py: 6, px: 6, overflowX: "hidden", overflowY: "auto", overscrollBehavior: "contain", outline: "none" })}>
          <div role="presentation" {...baseStyle({ position: "relative", h: rows.total })}>
            {lines.slice(rows.start, rows.end).map((i, n) => {
              const line = rows.start + n;
              if (typeof i === "string") return <div key={`group ${i}`} aria-hidden="true" {...baseStyle({ position: "absolute", top: 0, insetX: 0, h: HEADING, display: "flex", alignItems: "flex-end", px: 9, pb: 5, text: "caption", color: "ink-tertiary", translate: `0 ${rows.top(line)}px` })}><span {...baseStyle({ truncate: true })}>{i}</span></div>;
              const { command, at } = found[i]!;
              return (
                <div
                  key={command.id}
                  {...list.rowProps(i)}
                  aria-selected={i === list.active}
                  // The field keeps the focus, and with it the keyboard of a phone.
                  onPointerDown={(e) => e.preventDefault()}
                  onPointerMove={(e) => e.pointerType === "mouse" && (e.movementX || e.movementY) && i !== list.active && list.start(i)}
                  onClick={() => list.choose(i)}
                  {...baseStyle(row, { position: "absolute", top: 0, insetX: 0, w: "auto", minH: 0, py: 0, h: height, translate: `0 ${rows.top(line)}px`, gap: 10, outline: { forcedColors: i === list.active ? "2px thread" : "none" }, outlineOffset: -2, bg: i === list.active ? "control" : "transparent", color: { disabled: "ink-tertiary" } })}
                >
                  {command.icon && <span {...baseStyle({ display: "grid", placeItems: "center", w: 16, shrink: 0, color: "ink-secondary" })}>{command.icon}</span>}
                  <span {...baseStyle({ grow: 1, truncate: true })}><Marked text={command.label} at={at} /></span>
                  {command.group && <span {...(grouped ? hidden : baseStyle({ shrink: 0, text: "caption", color: "ink-tertiary" }))}>{command.group}</span>}
                  {command.shortcut && <Kbd keys={command.shortcut} plain />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
