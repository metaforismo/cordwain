import { Fragment as Section, useLayoutEffect, useState } from "react";
import type { CommandPaletteProps, Command } from "../components/palette";
import { match } from "../logic/rank";
import { Button } from "./button";
import { Sheet } from "./dialog";
import { Heading } from "./heading";
import { Input } from "./input";
import { Text } from "./text";

export type { CommandPaletteProps, Command };
export function CommandPalette({ open, onClose, commands, label = "Commands", placeholder = "Type a command",
  initialQuery = "", empty = "Nothing found." }: CommandPaletteProps) {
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
  return <Sheet title={label} open={open} onClose={onClose} stops={[1]}>
    <Input value={query} placeholder={placeholder} accessibilityLabel={label} onChange={value => { type(value); move(0); }}
      onSubmitEditing={() => run(current)} onKeyPress={({ nativeEvent: { key } }) => {
        if (key === "Escape") onClose();
        if (enabled.length && (key === "ArrowDown" || key === "ArrowUp"))
          move((index + (key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length);
      }} />
    {!found.length && (typeof empty === "string" ? <Text>{empty}</Text> : empty)}
    {found.map(({ command, group }, i) => <Section key={command.id}>
      {group && group !== found[i - 1]?.group && <Heading level={4}>{group}</Heading>}
      <Button icon={command.icon} disabled={!!command.disabled} pressed={command === current}
        variant={command === current ? "secondary" : "quiet"} onClick={() => run(command)}>{command.label}</Button>
    </Section>)}
  </Sheet>;
}
