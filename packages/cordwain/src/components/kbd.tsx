import { Fragment, useSyncExternalStore } from "react";
import { baseStyle, type Classes } from "../style";
import { isMac } from "../logic/dom";
import { hidden } from "./look";

const MAC: Readonly<Record<string, readonly [sign: string, name: string]>> = {
  Mod: ["⌘", "Command"], Ctrl: ["⌃", "Control"], Alt: ["⌥", "Option"], Shift: ["⇧", "Shift"],
};
const OTHER: typeof MAC = { Mod: ["Ctrl", "Control"], Ctrl: ["Ctrl", "Control"], Alt: ["Alt", "Alt"], Shift: ["Shift", "Shift"] };
const BOTH: typeof MAC = {
  Enter: ["↵", "Enter"], Escape: ["Esc", "Escape"], Backspace: ["⌫", "Delete"], ArrowUp: ["↑", "Up arrow"], ArrowDown: ["↓", "Down arrow"],
  ArrowLeft: ["←", "Left arrow"], ArrowRight: ["→", "Right arrow"], Space: ["Space", "Space"], Tab: ["Tab", "Tab"],
};

/** "Mod K" for `aria-keyshortcuts`, which has its own names. */
export const ariaKeys = (keys: string): string | undefined =>
  /,|then/.test(keys) ? undefined : keys.split(" ").map((k) => (k === "Mod" ? (isMac() ? "Meta" : "Control") : k === "Ctrl" ? "Control" : k)).join("+");

const never = () => () => undefined;

/** Keys to press, in the signs of the machine: "Mod Shift K", or one after the other: "Mod J, then A". */
export function Kbd({ keys, plain = false, className, style }: { /** Such as "Mod Shift K". */ readonly keys: string; /** Without the box, inside a menu. */ readonly plain?: boolean } & Classes) {
  // The server does not know the machine, so the first drawing is the same everywhere.
  const mac = useSyncExternalStore(never, isMac, () => false);
  const names = { ...BOTH, ...(mac ? MAC : OTHER) };
  const strokes = keys.split(/,\s*(?:then\s+)?/).map((s) => s.split(" ").filter(Boolean));
  return (
    <kbd {...baseStyle({ display: "inline-flex", alignItems: "center", gap: 4, font: "inherit", text: "caption", color: "ink-tertiary", whiteSpace: "nowrap" }, { className, style })}>
      <span {...hidden}>{strokes.map((s) => s.map((k) => names[k]?.[1] ?? k).join(" ")).join(", then ")}</span>
      {strokes.map((stroke, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true">then</span>}
          <span aria-hidden="true" dir="ltr" {...baseStyle({ display: "inline-flex", gap: mac ? 1 : 3 }, !plain && { px: 5, minW: 20, justifyContent: "center", py: 1, r: "xs", border: "line-strong", bg: "overlay", shadow: "lip", color: "ink-secondary" })}>
            {stroke.map((k, j) => (
              <span key={j}>{names[k]?.[0] ?? k}{!mac && j < stroke.length - 1 && "+"}</span>
            ))}
          </span>
        </Fragment>
      ))}
    </kbd>
  );
}
