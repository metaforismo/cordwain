import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { useLatest } from "./dom";
import { useListbox } from "./listbox";
import { usePanel } from "./overlay";
import { match } from "./rank";
import type { Option } from "./select";

/** Finds options somewhere else. The signal tells it that nobody waits for this answer any more. */
export type Load<V extends string | number> = (query: string, signal: AbortSignal) => Promise<readonly Option<V>[]>;
export interface Found<V extends string | number> {
  readonly option: Option<V>;
  /** Which letters of the label were typed. */
  readonly at: readonly number[];
}

export interface ComboboxOptions<V extends string | number> {
  readonly options: readonly Option<V>[] | Load<V>;
  /** The chosen ones: none, one, or several with `many`. */
  readonly value: readonly V[];
  readonly onChange: (value: readonly V[]) => void;
  readonly many?: boolean;
  /** Options that are chosen already but not loaded yet, so that their names are known. */
  readonly known?: readonly Option<V>[];
  /** Makes something new of a text that is not in the list. */
  readonly onCreate?: ((text: string) => void) | undefined;
  readonly disabled?: boolean;
  /** Milliseconds of rest before it asks elsewhere. */
  readonly wait?: number;
}

type Answer<V extends string | number> = { readonly state: "waiting" | "done" | "failed"; readonly options: readonly Option<V>[] };

function useLoaded<V extends string | number>(source: ComboboxOptions<V>["options"], query: string, active: boolean, wait: number) {
  const [answer, setAnswer] = useState<Answer<V>>({ state: "waiting", options: [] });
  const [again, setAgain] = useState(0);
  const load = useLatest((q: string, signal: AbortSignal) => (typeof source === "function" ? source(q, signal) : Promise.resolve(source)));
  const elsewhere = typeof source === "function";
  useEffect(() => {
    if (!elsewhere || !active) return undefined;
    const stop = new AbortController();
    // What was found before stays in sight until there is something newer.
    setAnswer((a) => ({ ...a, state: "waiting" }));
    const timer = setTimeout(() => {
      load(query, stop.signal).then(
        (options) => !stop.signal.aborted && setAnswer({ state: "done", options }),
        () => !stop.signal.aborted && setAnswer({ state: "failed", options: [] }),
      );
    }, query ? wait : 0);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [elsewhere, active, query, wait, again, load]);
  return { answer: elsewhere ? answer : null, retry: () => setAgain((n) => n + 1) };
}

/** A field that finds what it chooses from. The focus never leaves the field. */
export function useCombobox<V extends string | number>({ options: source, value, onChange, many = false, known, onCreate, disabled = false, wait = 160 }: ComboboxOptions<V>) {
  const [open, setOpen] = useState(false);
  /** What was typed since the last choice, null for nothing. */
  const [typed, setTyped] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<(index: number, block?: "nearest" | "center") => void>(() => undefined);
  const statusId = useId();
  const query = (typed ?? "").trim();
  const { answer, retry } = useLoaded(source, query, open, wait);
  const all = answer ? answer.options : (source as readonly Option<V>[]);

  // Names stay known when the list has moved on to other options.
  const names = useRef(new Map<V, Option<V>>()).current;
  for (const o of known ?? []) if (!names.has(o.value)) names.set(o.value, o);
  for (const o of all) if (value.includes(o.value)) names.set(o.value, o);
  const chosen = value.map((v) => names.get(v) ?? { value: v, label: String(v) });

  const elsewhere = answer !== null;
  const found = useMemo<readonly Found<V>[]>(() => {
    // Whoever answered the question has done the choosing.
    if (!query || elsewhere) return all.map((option) => ({ option, at: match(query, option.label)?.at ?? [] }));
    const some: (Found<V> & { score: number; order: number })[] = [];
    all.forEach((option, order) => {
      const inLabel = match(query, option.label);
      const inHint = inLabel || !option.hint ? null : match(query, option.hint);
      if (inLabel) some.push({ option, at: inLabel.at, score: inLabel.score, order });
      else if (inHint) some.push({ option, at: [], score: inHint.score - 2000, order });
    });
    return some.sort((a, b) => b.score - a.score || a.order - b.order);
  }, [all, query, elsewhere]);
  const exact = found.some((f) => f.option.label.toLowerCase() === query.toLowerCase());
  const canCreate = Boolean(onCreate) && query !== "" && !exact && answer?.state !== "waiting";
  const count = found.length + (canCreate ? 1 : 0);
  const single = many ? null : (chosen[0] ?? null);

  const close = () => {
    setOpen(false);
    setTyped(null);
  };
  const remove = (v: V) => onChange(value.filter((x) => x !== v));
  const list = useListbox({
    count,
    labelOf: (i) => found[i]?.option.label ?? query,
    isDisabled: (i) => found[i]?.option.disabled ?? false,
    selected: single ? found.findIndex((f) => f.option.value === single.value) : -1,
    typing: false,
    loop: true,
    reveal: (i) => view.current(i),
    onSelect: (i) => {
      const option = found[i]?.option;
      if (!option) onCreate?.(query);
      else {
        names.set(option.value, option);
        if (many) onChange(value.includes(option.value) ? value.filter((x) => x !== option.value) : [...value, option.value]);
        else if (option.value !== value[0]) onChange([option.value]);
      }
      if (many) setTyped(null);
      else close();
    },
  });
  // With something typed the best answer is ready for Enter.
  const [seen, setSeen] = useState<unknown>(found);
  if (seen !== found) {
    setSeen(found);
    if (query) list.start(found.findIndex((f) => !f.option.disabled) >= 0 ? found.findIndex((f) => !f.option.disabled) : canCreate ? 0 : -1);
    else if (list.active >= count) list.clear();
  }

  const panel = usePanel({ open: open && !disabled, anchor: box, onClose: close, placement: { matchWidth: true, gap: 4 }, outside: "through" });
  const show = () => {
    if (disabled || open) return;
    setOpen(true);
    if (single) list.start(found.findIndex((f) => f.option.value === single.value));
    else list.clear();
  };

  const status = !open ? "" : answer?.state === "waiting" ? "Looking" : answer?.state === "failed" ? "The list could not be loaded." : found.length === 0 ? "Nothing found" : `${found.length} ${found.length === 1 ? "result" : "results"}`;
  return {
    open, found, chosen, canCreate, query, status, statusId, retry, remove,
    mounted: panel.mounted,
    state: answer?.state ?? "done",
    active: list.active,
    boxRef: box,
    view,
    panelProps: panel.props,
    listProps: { ...list.listProps, "aria-multiselectable": many || undefined } as const,
    rowProps: (i: number) => ({
      ...list.rowProps(i),
      "aria-selected": i < found.length && value.includes(found[i]!.option.value),
      // The field keeps the focus, and with it the keyboard of a phone.
      onPointerDown: (e: PointerEvent) => e.preventDefault(),
      onPointerMove: (e: PointerEvent) => {
        if (e.pointerType === "mouse" && (e.movementX || e.movementY) && i !== list.active && !found[i]?.option.disabled) list.start(i);
      },
      onClick: () => list.choose(i),
    }),
    /** For the button at the end of the field. */
    toggle: () => {
      if (open) close();
      else show();
      input.current?.focus();
    },
    inputProps: {
      ref: input,
      type: "text",
      role: "combobox",
      "aria-expanded": open,
      "aria-haspopup": "listbox",
      "aria-controls": open ? list.listProps.id : undefined,
      "aria-autocomplete": "list",
      ...(open ? list.focusProps : undefined),
      autoComplete: "off",
      autoCapitalize: "off",
      spellCheck: false,
      disabled,
      value: typed ?? single?.label ?? "",
      // While it is open the list takes Escape, and the text goes back with it.
      "data-takes-escape": !open && typed !== null ? "" : undefined,
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        setTyped(e.target.value);
        setOpen(true);
        // An emptied field has nothing chosen.
        if (!many && !e.target.value && value.length) onChange([]);
      },
      onPointerDown: (e: PointerEvent<HTMLInputElement>) => {
        if (e.button === 0) show();
      },
      onBlur: (e: FocusEvent<HTMLElement>) => {
        if (!panel.ref.current?.contains(e.relatedTarget)) close();
      },
      onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" && !open && typed !== null) {
          e.preventDefault();
          setTyped(null);
        } else if (e.key === "Backspace" && many && !e.currentTarget.value && value.length) onChange(value.slice(0, -1));
        else if (!open) {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          show();
        } else if (e.key === "Tab") {
          if (!many && query && list.active >= 0) list.choose(list.active);
        } else if (e.key === "Enter" && list.active < 0) {
          e.preventDefault();
          close();
        } else list.onKey(e);
      },
    } as const,
  };
}
