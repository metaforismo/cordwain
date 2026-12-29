import { useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { baseStyle } from "../style";
import { useMenu, useMenuPanel, type MenuItem, type MenuPanelOptions, type TriggerProps } from "../logic/menu";
import type { Box, Placement } from "../logic/position";
import { CheckIcon, EndIcon } from "./icons";
import { Kbd } from "./kbd";
import { panel, row } from "./look";

export interface MenuProps {
  readonly items: readonly MenuItem[];
  /** Draws the button with what it is given. */
  readonly trigger: (props: TriggerProps) => ReactNode;
  readonly placement?: Placement;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
}

/** Things to do, behind a button. Press and slide to an item, or click and choose. */
export function Menu({ trigger, ...options }: MenuProps) {
  const menu = useMenu(options);
  return (
    <>
      {trigger(menu.triggerProps)}
      <MenuPanel {...menu.panel} />
    </>
  );
}

export function MenuPanel(options: MenuPanelOptions) {
  const menu = useMenuPanel(options);
  const { items } = options;
  if (!menu.mounted) return null;
  const withMarks = items.some((i) => "checked" in i && i.checked !== undefined);
  const withIcons = items.some((i) => "icon" in i && i.icon);
  return (
    <div {...menu.menuProps} {...baseStyle(panel, { minW: 200 })}>
      {items.map((item, i) => {
        if (item.type === "separator") return <div key={i} role="separator" {...baseStyle({ h: "$width-hairline", mx: 9, my: 5, bg: "line-strong" })} />;
        if (item.type === "heading") return <div key={i} role="presentation" {...baseStyle({ px: 9, pt: 7, pb: 3, text: "caption", color: "ink-tertiary" })}>{item.label}</div>;
        const isActive = menu.itemProps(i)["data-active"];
        return (
          <div key={i} {...menu.itemProps(i)} {...baseStyle(row, { outline: { forcedColors: isActive ? "2px thread" : "none" }, outlineOffset: -2, bg: isActive ? "control" : "transparent", color: { default: item.danger ? "danger" : "ink", disabled: "ink-tertiary" }, cursor: { disabled: "not-allowed" } })}>
            {withMarks && <span {...slot}>{item.checked && <CheckIcon />}</span>}
            {withIcons && <span {...baseStyle(slot, { color: item.danger ? undefined : "ink-secondary" })}>{item.icon}</span>}
            <span {...baseStyle({ grow: 1, minW: 0 })}>
              <span {...baseStyle({ display: "block", truncate: true })}>{item.label}</span>
              {item.hint && <span {...baseStyle({ display: "block", text: "caption", color: "ink-tertiary" })}>{item.hint}</span>}
            </span>
            {item.shortcut && <Kbd keys={item.shortcut} plain {...baseStyle({ ms: 16 })} />}
            {item.items && <span {...baseStyle(slot, { ms: 8, color: "ink-tertiary" })}><EndIcon /></span>}
          </div>
        );
      })}
      {items.map((_, i) => {
        const sub = menu.subPanel(i);
        return sub && <MenuPanel key={`s${i}`} {...sub} />;
      })}
    </div>
  );
}
const slot = baseStyle({ display: "grid", placeItems: "center", w: 16, shrink: 0 });

export interface ContextMenuProps {
  readonly items: readonly MenuItem[];
  readonly label: string;
  readonly children: (props: {
    onContextMenu(e: MouseEvent<HTMLElement>): void;
    onPointerDown(e: PointerEvent<HTMLElement>): void;
    onKeyDown(e: KeyboardEvent<HTMLElement>): void;
  }) => ReactNode;
}

/** A menu for a place: right click, a long press, or the menu key. */
export function ContextMenu({ items, label, children }: ContextMenuProps) {
  const [point, setPoint] = useState<Box | null>(null);
  const [open, setOpen] = useState(false);
  const [byKey, setByKey] = useState(false);
  const from = useRef<HTMLElement>(null);
  const id = useId();
  const show = (el: HTMLElement, box: Box, key: boolean) => {
    from.current = document.activeElement instanceof HTMLElement && el.contains(document.activeElement) ? document.activeElement : null;
    setPoint(box);
    setByKey(key);
    setOpen(true);
  };
  const beside = (el: HTMLElement): Box => {
    const { left, bottom } = el.getBoundingClientRect();
    return { left, top: bottom, width: 0, height: 0 };
  };
  return (
    <>
      {children({
        onContextMenu(e) {
          e.preventDefault();
          if (open) return;
          // A key gives no place, or the corner of the page.
          const key = e.button !== 2 && (e.nativeEvent as unknown as globalThis.PointerEvent).pointerType !== "touch" && e.detail === 0 && !e.ctrlKey;
          show(e.currentTarget, key ? beside(e.target as HTMLElement) : { left: e.clientX, top: e.clientY, width: 0, height: 0 }, key);
        },
        onPointerDown(e) {
          // iOS sends no contextmenu event.
          if (e.pointerType !== "touch") return;
          const el = e.currentTarget;
          const { clientX: left, clientY: top } = e;
          const timer = setTimeout(() => {
            stop();
            show(el, { left, top, width: 0, height: 0 }, false);
          }, 500);
          const moved = (m: globalThis.PointerEvent) => Math.hypot(m.clientX - left, m.clientY - top) > 10 && stop();
          const stop = () => {
            clearTimeout(timer);
            removeEventListener("pointermove", moved);
            for (const name of ["pointerup", "pointercancel", "contextmenu"]) removeEventListener(name, stop);
          };
          addEventListener("pointermove", moved);
          for (const name of ["pointerup", "pointercancel", "contextmenu"]) addEventListener(name, stop);
        },
        onKeyDown(e) {
          if (e.key !== "ContextMenu" && !(e.key === "F10" && e.shiftKey)) return;
          e.preventDefault();
          show(e.currentTarget, beside(e.target as HTMLElement), true);
        },
      })}
      <MenuPanel
        items={items}
        label={label}
        id={id}
        open={open}
        point={point}
        anchor={from}
        placement={{ gap: 0 }}
        start={byKey ? "first" : "none"}
        close={(reason) => {
          setOpen(false);
          if (reason !== "focus" && reason !== "blur") from.current?.focus({ preventScroll: true });
        }}
      />
    </>
  );
}
