import { useEffect, useRef } from "react";
import { baseStyle, type Classes } from "../style";
import { useCombobox, type ComboboxOptions, type Found, type Load } from "../logic/combobox";
import { useCoarse } from "../logic/media";
import type { Option } from "../logic/select";
import { useVirtual } from "../logic/virtual";
import { Button } from "./button";
import { useField } from "./field-context";
import { CheckIcon, PlusIcon, SpinnerIcon, UpDownIcon } from "./icons";
import { hidden, panel, row, well } from "./look";
import { Marked } from "./marked";
import { Tags } from "./tags";

export type ComboboxProps<V extends string | number> = Classes & {
  /** The name, when no `Field` around it gives one. */
  readonly label?: string;
  readonly id?: string;
  /** The options, or a function that finds them elsewhere. */
  readonly options: readonly Option<V>[] | Load<V>;
  /** Options that are chosen already but not loaded yet. */
  readonly known?: readonly Option<V>[];
  /** Lets people add what is missing. Told the text. */
  readonly onCreate?: (text: string) => void;
  readonly placeholder?: string;
  readonly empty?: string;
  readonly disabled?: boolean;
  /** Sends the value with a form, once for each. */
  readonly name?: string;
} & (
    | { readonly many: true; readonly value: readonly V[]; readonly onChange: (value: readonly V[]) => void }
    | { readonly many?: false; readonly value: V | null; readonly onChange: (value: V | null) => void }
  );

/** One or several out of very many, found by typing. */
export function Combobox<V extends string | number>(props: ComboboxProps<V>) {
  const { label, id, options, known, onCreate, placeholder = "Type to find", empty = "Nothing found.", disabled = false, name, many = false, className, style } = props;
  const field = useField({ id, "aria-label": label });
  const values = props.many ? props.value : props.value === null ? [] : [props.value];
  const box = useCombobox<V>({
    options, many, disabled, onCreate, value: values, ...(known && { known }),
    onChange: (next) => (props.many ? props.onChange(next) : props.onChange(next[0] ?? null)),
  });
  const input = (
    <input
      {...box.inputProps}
      {...field}
      aria-label={label}
      placeholder={values.length && many ? undefined : placeholder}
      {...baseStyle({ grow: 1, basis: many ? `calc(${Math.max(values.length ? 1 : 12, box.inputProps.value.length)}ch + 16px)` : undefined, w: many ? 24 : "100%", minW: 0, h: many ? { default: 24, touch: 34 } : "100%", m: 0, p: 0, px: many ? 4 : 0, border: 0, bg: "transparent", color: "ink", font: "inherit", text: "input", outline: "none", cursor: { disabled: "not-allowed" }, "::placeholder": { color: "ink-tertiary", opacity: 1 } })}
    />
  );
  return (
    <>
      <div
        ref={box.boxRef}
        role="presentation"
        aria-invalid={field["aria-invalid"]}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button,input")) return;
          e.preventDefault();
          e.currentTarget.querySelector("input")?.focus();
        }}
        {...baseStyle(well, { display: "flex", alignItems: "center", gap: 4, w: "100%", minW: 0, minH: "md", h: many ? undefined : "md", ps: many && values.length ? 4 : many ? 7 : 11, pe: 4, cursor: disabled ? "not-allowed" : "text", opacity: disabled ? 0.5 : undefined }, { className, style })}
      >
        {many ? <Tags tags={box.chosen.map((o) => ({ key: String(o.value), label: o.label, icon: o.icon }))} disabled={disabled} onRemove={(i) => box.remove(values[i]!)}>{input}</Tags> : input}
        <button type="button" tabIndex={-1} aria-label="Show the list" disabled={disabled} onPointerDown={(e) => e.preventDefault()} onClick={box.toggle} {...baseStyle({ display: "grid", placeItems: "center", alignSelf: "stretch", w: 28, shrink: 0, m: 0, p: 0, border: 0, bg: "transparent", color: "ink-tertiary", cursor: { default: "pointer", disabled: "not-allowed" } })}>
          {box.open && box.state === "waiting" ? <span {...baseStyle({ animation: { default: "spin 900ms linear infinite", reduced: "pulse 1.6s ease-in-out infinite" } })}><SpinnerIcon /></span> : <UpDownIcon />}
        </button>
      </div>
      {name && values.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
      <span role="status" {...hidden}>{box.status}</span>
      {box.mounted && (
        <div {...box.panelProps} {...baseStyle(panel, { display: { default: "none", open: "flex" }, flexDirection: "column", p: 0, overflowY: "hidden" })}>
          <Body box={box} empty={empty} label={label} labelledBy={field["aria-labelledby"]} />
        </div>
      )}
    </>
  );
}

type Box<V extends string | number> = ReturnType<typeof useCombobox<V>>;
const HEAD = 28;

/** Mounted with the panel, so that it can measure it. Only the rows in sight are drawn. */
function Body<V extends string | number>({ box, empty, label, labelledBy }: { readonly box: Box<V>; readonly empty: string; readonly label: string | undefined; readonly labelledBy: string | undefined }) {
  const { found, canCreate, active } = box;
  const scroller = useRef<HTMLDivElement>(null);
  const tall = found.some((f) => f.option.hint);
  const height = (useCoarse() ? 44 : 32) + (tall ? 14 : 0);
  const head = (i: number) => (!box.query && i < found.length && found[i]!.option.group && found[i]!.option.group !== found[i - 1]?.option.group ? HEAD : 0);
  const grouped = !box.query && found.some((f) => f.option.group);
  const rows = useVirtual({ count: found.length + (canCreate ? 1 : 0), size: grouped ? (i) => height + head(i) : height, scroller, padding: 5 });
  const { view } = box;
  useEffect(() => {
    view.current = rows.reveal;
    if (active >= 0) rows.reveal(active, "center");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only where it opens.
  }, []);
  if (box.state === "failed") {
    return (
      <div {...baseStyle({ display: "grid", justifyItems: "center", gap: 10, p: 18, textAlign: "center", color: "ink-secondary" })}>
        The list could not be loaded.
        <Button size="sm" onPointerDown={(e) => e.preventDefault()} onClick={box.retry}>Try again</Button>
      </div>
    );
  }
  if (!found.length && !canCreate) return <p {...baseStyle({ m: 0, px: 14, py: 16, color: "ink-tertiary" })}>{box.state === "waiting" ? "Looking…" : empty}</p>;
  return (
    <div ref={scroller} {...box.listProps} aria-label={label} aria-labelledby={labelledBy} {...baseStyle({ minH: 0, maxH: 340, h: rows.total + 10, p: 5, overflowX: "hidden", overflowY: "auto", overscrollBehavior: "contain", opacity: box.state === "waiting" ? 0.6 : 1 })}>
      <div role="presentation" {...baseStyle({ position: "relative", h: rows.total })}>
        {Array.from({ length: rows.end - rows.start }, (_, n) => {
          const i = rows.start + n;
          const top = head(i);
          return (
            <div key={found[i]?.option.value ?? " new"} role="presentation" {...baseStyle({ position: "absolute", top: 0, insetX: 0, translate: `0 ${rows.top(i)}px` })}>
              {top > 0 && <div role="presentation" {...baseStyle({ h: top, ps: 35, pt: 8, text: "caption", color: "ink-tertiary" })}>{found[i]!.option.group}</div>}
              <Line box={box} index={i} found={found[i]} height={height} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Line<V extends string | number>({ box, index, found, height }: { readonly box: Box<V>; readonly index: number; readonly found: Found<V> | undefined; readonly height: number }) {
  const props = box.rowProps(index);
  return (
    <div {...props} {...baseStyle(row, { h: height, minH: 0, py: 0, outline: { forcedColors: index === box.active ? "2px thread" : "none" }, outlineOffset: -2, bg: index === box.active ? "control" : "transparent", color: { disabled: "ink-tertiary" }, cursor: { disabled: "not-allowed" } })}>
      <span {...baseStyle({ w: 16, shrink: 0, color: "accent-ink" })}>{found ? props["aria-selected"] && <CheckIcon /> : <PlusIcon />}</span>
      {found?.option.icon}
      <span {...baseStyle({ grow: 1, minW: 0 })}>
        <span {...baseStyle({ display: "block", truncate: true })}>{found ? <Marked text={found.option.label} at={found.at} /> : <>Add “{box.query}”</>}</span>
        {found?.option.hint && <span {...baseStyle({ display: "block", truncate: true, text: "caption", color: "ink-tertiary" })}>{found.option.hint}</span>}
      </span>
    </div>
  );
}
