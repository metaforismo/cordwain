import { useId, useRef, useState, type KeyboardEvent } from "react";
import { baseStyle, type Classes } from "../style";
import { nearest } from "../logic/collection";
import { isRtl } from "../logic/dom";
import type { MenuItem } from "../logic/menu";
import { focusRing } from "./look";
import { MenuPanel } from "./menu";

export interface MenubarProps extends Classes {
  readonly label: string;
  /** Each menu with its name and items. */
  readonly menus: readonly { readonly label: string; readonly items: readonly MenuItem[]; readonly disabled?: boolean }[];
}

/** The menus of an app in a row. Once one is open the others open by themselves, as in every desktop app. */
export function Menubar({ label, menus, className, style }: MenubarProps) {
  const id = useId();
  const [open, setOpen] = useState(-1);
  const [start, setStart] = useState<"first" | "last" | "none">("none");
  const [stop, setStop] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const items = { count: menus.length, isDisabled: (i: number) => menus[i]?.disabled ?? false };
  const go = (index: number, how: typeof start) => {
    setStop(index);
    if (open < 0) buttons.current[index]?.focus();
    else {
      setStart(how);
      setOpen(index);
    }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const from = open >= 0 ? open : stop;
    if (step) {
      const way = (isRtl(e.currentTarget) ? -step : step) as 1 | -1;
      const next = nearest(items, from + way, way);
      go(next >= 0 ? next : nearest(items, way > 0 ? 0 : menus.length - 1, way), "first");
    } else if (open < 0 && (e.key === "Home" || e.key === "End")) go(e.key === "Home" ? nearest(items, 0, 1) : nearest(items, menus.length - 1, -1), "none");
    else if (open < 0 && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
      setStart(e.key === "ArrowUp" ? "last" : "first");
      setOpen(stop);
    } else return;
    e.preventDefault();
  };
  return (
    <div role="menubar" aria-label={label} onKeyDown={onKeyDown} {...baseStyle({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, m: 0 }, { className, style })}>
      {menus.map((m, i) => (
        <span key={m.label} role="none">
          <button
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="menuitem"
            id={`${id}b${i}`}
            aria-haspopup="menu"
            aria-expanded={open === i}
            aria-controls={open === i ? `${id}m${i}` : undefined}
            tabIndex={i === stop ? 0 : -1}
            disabled={m.disabled}
            onFocus={() => setStop(i)}
            onPointerDown={(e) => {
              if (e.button !== 0 || e.pointerType !== "mouse") return;
              e.preventDefault();
              buttons.current[i]?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
              setStart("none");
              setOpen(open === i ? -1 : i);
            }}
            onClick={(e) => {
              if ((e.nativeEvent as unknown as globalThis.PointerEvent).pointerType === "mouse" && e.detail > 0) return;
              setStart(e.detail === 0 ? "first" : "none");
              setOpen(open === i ? -1 : i);
            }}
            onPointerEnter={(e) => {
              if (e.pointerType !== "mouse" || open < 0 || open === i || m.disabled) return;
              setStart("none");
              setOpen(i);
            }}
            {...baseStyle(focusRing, { h: "sm", px: 10, py: 0, m: 0, border: 0, r: "sm", bg: { default: "transparent", hover: "control", open: "control" }, color: { default: "ink-secondary", hover: "ink", open: "ink" }, font: "inherit", text: "label", cursor: { default: "default", disabled: "not-allowed" }, opacity: { disabled: 0.45 }, outlineOffset: { focus: 0 } })}
          >
            {m.label}
          </button>
          <MenuPanel
            items={m.items}
            open={open === i}
            anchor={{ get current() { return buttons.current[i] ?? null; } }}
            placement={{ gap: 4 }}
            start={start}
            id={`${id}m${i}`}
            labelledBy={`${id}b${i}`}
            close={(reason) => {
              setOpen((now) => (now === i ? -1 : now));
              if (reason !== "focus" && reason !== "blur") buttons.current[i]?.focus({ preventScroll: true });
            }}
          />
        </span>
      ))}
    </div>
  );
}
