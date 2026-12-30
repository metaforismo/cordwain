import { useContext, useEffect, useState, type ReactNode } from "react";
import type { Option, SelectOptions } from "../logic/select";
import type { Load } from "../logic/combobox";
import type { MenuItem } from "../logic/menu";
import { match } from "../logic/rank";
import { Button } from "./button";
import { ListPanel } from "./dialog";
import { Choice, Empty, Group, Search } from "./option-row";
import { FieldContext } from "./input-context";
import { Commands } from "./menu";
import { Text } from "./text";
import type { StyleInput } from "./host";

type Value = string | number;
interface ChoiceProps<V extends Value> {
  /** Name when there is no enclosing field. */
  readonly label?: string;
  /** Identifier of the trigger. */
  readonly id?: string;
  /** Words when empty. */
  readonly placeholder?: string;
  /** Draw the selected options. */
  readonly renderValue?: (options: readonly Option<V>[]) => ReactNode;
  /** Trigger style. */
  readonly style?: StyleInput;
}
export type SelectProps<V extends Value> = SelectOptions<V> & ChoiceProps<V> & {
  /** Trigger size. */
  readonly size?: "sm" | "md";
};
export type ComboboxProps<V extends Value> = ChoiceProps<V> & {
  /** Available values or cancellable search. */
  readonly options: readonly Option<V>[] | Load<V>;
  /** Already selected remote options. */
  readonly known?: readonly Option<V>[];
  /** Accept a newly typed value. */
  readonly onCreate?: (text: string) => void;
  /** Disable the trigger. */
  readonly disabled?: boolean;
  /** Words for no matches. */
  readonly empty?: string;
} & ({ readonly many: true; readonly value: readonly V[]; readonly onChange: (value: readonly V[]) => void }
  | { readonly many?: false; readonly value: V | null; readonly onChange: (value: V | null) => void });

export function Select<V extends Value>(props: SelectProps<V>) {
  return <Picker<V> {...props} />;
}
export function Combobox<V extends Value>(props: ComboboxProps<V>) {
  return <Picker<V> {...props} search />;
}

function Picker<V extends Value>(props: SelectProps<V> | (ComboboxProps<V> & { search: true })) {
  const field = useContext(FieldContext);
  const combo = "search" in props ? props : undefined;
  const [open, show] = useState(false);
  const [query, type] = useState("");
  const [answer, set] = useState<readonly Option<V>[]>([]);
  const [picked, remember] = useState<readonly Option<V>[]>([]);
  const [status, report] = useState("");
  const source = props.options;
  const remote = typeof source === "function";
  useEffect(() => {
    if (!remote || !open) return;
    const controller = new AbortController();
    report("Searching…");
    set([]);
    async function read(load: Load<V>) {
      try {
        const result = await load(query, controller.signal);
        if (!controller.signal.aborted) { set(result); report(""); }
      } catch {
        if (!controller.signal.aborted) report("Search failed. Try another search.");
      }
    }
    void read(source);
    return () => controller.abort();
  }, [source, query, open, remote]);
  const options = remote ? answer : source;
  const values = props.many ? props.value : props.value === null ? [] : [props.value];
  const known = [...options, ...picked, ...combo?.known ?? []];
  const selected = values.flatMap(value => known.find(o => o.value === value) ?? []);
  const label = props.label ?? field?.label ?? (combo ? "Type to find" : "Choose");
  const words = selected.map(o => o.label).join(", ") || props.placeholder || label;
  const close = () => { show(false); type(""); };
  function choose(o: Option<V>) {
    if (o.disabled) return;
    if (remote) remember([...selected.filter(item => item.value !== o.value), o]);
    if (props.many) props.onChange(values.includes(o.value) ? values.filter(v => v !== o.value) : [...values, o.value]);
    else { props.onChange(o.value); close(); }
  }
  const button = {
    id: props.id ?? field?.id, disabled: !!props.disabled, accessibilityLabel: label,
    accessibilityHint: field?.invalid ? "Invalid selection" : words, style: props.style,
    children: props.renderValue?.(selected) ?? words,
  };
  if (!("search" in props) && options.length <= 7) {
    const items: MenuItem[] = [];
    options.forEach((o, index) => {
      if (o.group && options[index - 1]?.group !== o.group) items.push({ type: "heading", label: o.group });
      items.push({ label: o.label, checked: values.includes(o.value), disabled: !!o.disabled, keepOpen: !!props.many,
        icon: o.icon, ...(o.hint && { hint: o.hint }), onSelect: () => choose(o) });
    });
    return <Commands items={items} option={(i, choose) => {
      const item = items[i]!;
      if (item.type === "heading") return <Group key={i}>{item.label}</Group>;
      if (item.type === "separator") return null;
      return <Choice key={i} {...item} selected={!!item.checked} choose={choose}
        divider={i + 1 < items.length && items[i + 1]?.type !== "heading"} />;
    }} trigger={trigger => <Button {...trigger} {...button} size={props.size ?? "md"} />} />;
  }
  const found = remote || !query ? options : options.flatMap(o => {
    const hit = match(query, o.label);
    return hit ? [{ o, score: hit.score }] : [];
  }).sort((a, b) => b.score - a.score).map(hit => hit.o);
  const create = combo?.onCreate;
  const groups: number[] = [];
  const rows: ReactNode[] = [];
  if (status) rows.push(<Text key="status" role="status">{status}</Text>);
  else if (!found.length) rows.push(<Empty key="empty" query={query}>{combo?.empty}</Empty>);
  found.forEach((o, i) => {
    if (o.group && o.group !== found[i - 1]?.group) {
      groups.push(rows.length);
      rows.push(<Group key={"group:" + i}>{o.group}</Group>);
    }
    rows.push(<Choice key={"item:" + o.value} {...o} selected={values.includes(o.value)}
      divider={i + 1 < found.length && o.group === found[i + 1]?.group} choose={() => choose(o)} />);
  });
  if (create && query.trim() && !found.some(o => o.label === query.trim()))
    rows.push(<Button key="create" onClick={() => { create(query.trim()); close(); }}>Add {query.trim()}</Button>);
  return <>
    <Button {...button} size={"size" in props ? props.size ?? "md" : "md"} onClick={() => show(true)} />
    <ListPanel title={label} open={open} onClose={close} stops={combo ? [1] : ["fit"]} groups={groups}
      search={(combo || options.length >= 15) && <Search accessibilityLabel="Search" value={query} onChange={type}
        placeholder={combo ? combo.placeholder ?? "Type to find" : "Search"} />}>
      {rows}
    </ListPanel>
  </>;
}
