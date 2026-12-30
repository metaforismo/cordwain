import { useLayoutEffect, useState } from "react";
import type { CommandPaletteProps, Command } from "../components/palette";
import { match } from "../logic/rank";
import { ListPanel } from "./dialog";
import { Choice, Empty, Group, Search } from "./option-row";



export type { CommandPaletteProps, Command };
export function CommandPalette({ open, onClose, commands, label = "Commands", placeholder = "Type a command",
  initialQuery = "", empty }: CommandPaletteProps) {
  const [query, type] = useState(initialQuery);
  const [recent, remember] = useState<string[]>([]);
  const [index, move] = useState(0);
  useLayoutEffect(() => { if (open) { type(initialQuery); move(0); } }, [open, initialQuery]);
  const found = commands.flatMap(command => {
    const hit = match(query, command.label + " " + (command.keywords ?? ""));
    if (!hit) return [];
    const rank = recent.indexOf(command.id);
    const latest = !query && rank >= 0;
    return [{ command, score: latest ? 5 - rank : hit.score, group: latest ? "Recent" : command.group }];
  }).sort((a, b) => b.score - a.score);
  const enabled = found.filter(row => !row.command.disabled);
  const current = enabled[index]?.command ?? enabled[0]?.command;
  function run(command?: Command) {
    if (!command || command.disabled) return;
    remember(ids => [command.id, ...ids.filter(id => id !== command.id)].slice(0, 5));
    onClose();
    command.run();
  }
  const groups: number[] = [];
  const rows: React.ReactNode[] = [];
  found.forEach(({ command, group }, i) => {
    if (group && group !== found[i - 1]?.group) {
      groups.push(rows.length);
      rows.push(<Group key={"group:" + i}>{group}</Group>);
    }
    rows.push(<Choice key={"item:" + command.id} {...command} hint={command.shortcut} selected={command === current}
      divider={i + 1 < found.length && group === found[i + 1]?.group} choose={() => run(command)} />);
  });
  return <ListPanel groups={groups} title={label} open={open} onClose={onClose} stops={[1]}
    search={<Search value={query} placeholder={placeholder} accessibilityLabel={label} onChange={value => { type(value); move(0); }}
      onSubmitEditing={() => run(current)} onKeyPress={({ nativeEvent: { key } }) => {
        if (key === "Escape") onClose();
        if (enabled.length && (key === "ArrowDown" || key === "ArrowUp"))
          move((index + (key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length);
      }} />}>
    {rows.length ? rows : <Empty query={query}>{empty}</Empty>}
  </ListPanel>;
}
