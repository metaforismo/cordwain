import { useId, useRef, type MouseEvent, type ReactNode, type Ref } from "react";
import { baseStyle, type Classes } from "../style";
import { firstFocus } from "../logic/dom";
import { useOpen, usePanel } from "../logic/overlay";
import type { Placement } from "../logic/position";
import { panel } from "./look";

export interface PopoverTrigger {
  readonly ref: Ref<HTMLButtonElement>;
  readonly "aria-haspopup": "dialog";
  readonly "aria-expanded": boolean;
  readonly "aria-controls": string | undefined;
  onClick(event: MouseEvent<HTMLElement>): void;
}
export interface PopoverProps extends Classes {
  readonly label: string;
  readonly trigger: (props: PopoverTrigger) => ReactNode;
  /** What is in it. A function gets a way to close it. */
  readonly children: ReactNode | ((close: () => void) => ReactNode);
  readonly placement?: Placement;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
}

/** A small panel beside what it belongs to. The rest of the page stays in reach. */
export function Popover({ label, trigger, children, placement = {}, open: controlled, onOpenChange, className, style }: PopoverProps) {
  const [open, setOpen] = useOpen(controlled, onOpenChange);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const back = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  const box = usePanel({
    open, anchor: button, placement, outside: "through",
    onClose: (reason) => (reason === "escape" ? back() : setOpen(false)),
    onEnter: (el) => (firstFocus(el) ?? el).focus({ preventScroll: true }),
  });
  return (
    <>
      {trigger({ ref: button, "aria-haspopup": "dialog", "aria-expanded": open, "aria-controls": open ? id : undefined, onClick: () => (open ? back() : setOpen(true)) })}
      {box.mounted && (
        <div {...box.props} id={id} role="dialog" aria-label={label} tabIndex={-1} {...baseStyle(panel, { p: 16, r: "lg", userSelect: "text", minW: 200 }, { className, style })}>
          {typeof children === "function" ? children(back) : children}
        </div>
      )}
    </>
  );
}
