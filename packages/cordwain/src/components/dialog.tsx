import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useDialog } from "../logic/dialog";
import { useSheet } from "../logic/sheet";
import { IconButton } from "./icon-button";
import { CrossIcon } from "./icons";
import { titled } from "./look";

export interface DialogProps extends Classes {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  /** Buttons, the main one last. They stay in sight while the rest scrolls. */
  readonly footer?: ReactNode;
  /** In pixels. A narrow screen makes it narrower. */
  readonly width?: number;
  /** False: only its own buttons close it, and there is no cross. */
  readonly dismissable?: boolean;
  /** A question that interrupts: a screen reader reads all of it at once. */
  readonly alert?: boolean;
}

const surface = baseStyle({ bg: "overlay", color: "ink", text: "body", font: "ui", textAlign: "start", whiteSpace: "normal", cursor: "auto", userSelect: "text", overflow: "hidden", outline: "none" });
const backdrop = baseStyle({
  "::backdrop": {
    bg: "scrim", opacity: { default: 0, open: { default: 1, enter: 0 } }, transition: "opacity, display, overlay", transitionBehavior: "allow-discrete", duration: { default: "press", open: "fast" },
  },
});

function Head({ title, titleId, onClose, center = false }: { readonly title: string; readonly titleId: string; readonly onClose: (() => void) | undefined; readonly center?: boolean }) {
  return (
    <header {...baseStyle({ display: "flex", alignItems: "center", gap: 12, shrink: 0, ps: 24, pe: 14, pt: center ? 4 : 18, pb: 6 })}>
      <h2 id={titleId} {...baseStyle(titled, { grow: 1, minW: 0 })}>{title}</h2>
      {onClose && (
        <IconButton label="Close" tooltip={false} data-close="" onClick={onClose}>
          <CrossIcon />
        </IconButton>
      )}
    </header>
  );
}

/** Stops everything for one question or one task. */
export function Dialog({ open, onClose, title, description, children, footer, width = 480, dismissable = true, alert = false, className, style }: DialogProps) {
  const dialog = useDialog({ open, onClose, dismissable, escape: dismissable || alert });
  if (!dialog.mounted) return null;
  return (
    <dialog
      {...dialog.dialogProps}
      role={alert ? "alertdialog" : undefined}
      aria-describedby={description ? dialog.descriptionId : undefined}
      {...baseStyle(surface, backdrop, {
        display: { default: "none", open: "flex" }, flexDirection: "column", position: "fixed", inset: 0, m: "auto", p: 0, w: width, h: "fit-content", maxW: "calc(100vw - 24px)", maxH: "calc(100dvh - 32px)", border: "line-strong", r: "xl", shadow: "dialog", z: "dialog",
        opacity: { default: 0, open: { default: 1, enter: 0 } }, scale: { default: 1, open: { default: 1, enter: 0.96 }, reduced: 1 },
        transition: "opacity, scale, display, overlay", transitionBehavior: "allow-discrete", duration: { default: "press", open: "base" }, ease: "out",
      }, { className, style })}
    >
      <Head title={title} titleId={dialog.titleId} onClose={dismissable ? onClose : undefined} />
      <div {...baseStyle({ display: "flex", flexDirection: "column", gap: 16, minH: 0, px: 24, pt: 4, pb: footer ? 16 : 24, overflowY: "auto", overscrollBehavior: "contain" })}>
        {description && <p id={dialog.descriptionId} {...baseStyle({ m: 0, color: "ink-secondary", textWrap: "pretty" })}>{description}</p>}
        {children}
      </div>
      {footer && <footer {...baseStyle({ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, shrink: 0, px: 24, pt: 14, pb: 18, borderT: "line" })}>{footer}</footer>}
    </dialog>
  );
}

export interface SheetProps extends Omit<DialogProps, "width" | "dismissable" | "alert"> {
  /** The edge it comes from. */
  readonly side?: "bottom" | "start" | "end";
  /** Heights it rests at, as parts of the whole, smallest first. Only for a sheet from below. */
  readonly stops?: readonly number[];
  /** Width of a sheet from the side. */
  readonly width?: number;
}

/** A panel from the edge of the screen. A finger can take it at any moment, also while it is moving. */
export function Sheet({ open, onClose, title, description, children, footer, side = "bottom", stops, width = 360, className, style }: SheetProps) {
  const sheet = useSheet({ open, onClose, side, ...(stops && { stops }) });
  if (!sheet.mounted) return null;
  const below = side === "bottom";
  return (
    <dialog
      {...sheet.dialogProps}
      aria-describedby={description ? sheet.descriptionId : undefined}
      {...baseStyle(surface, {
        display: { default: "none", open: "flex" }, flexDirection: "column", position: "fixed", m: 0, p: 0, border: "line-strong", shadow: "dialog", z: "dialog", willChange: "transform",
        "::backdrop": { bg: "scrim" },
      }, below
        ? { top: "auto", bottom: 0, insetX: 0, mx: "auto", w: "100%", maxW: 640, maxH: "92dvh", h: stops ? "92dvh" : "auto", r: "$radius-xl $radius-xl 0 0", borderB: 0, pb: "env(safe-area-inset-bottom, 0px)" }
        : { insetY: 0, start: side === "start" ? 0 : "auto", end: side === "end" ? 0 : "auto", w: width, maxW: "calc(100vw - 40px)", h: "100dvh", maxH: "none", borderY: 0 }, { className, style })}
    >
      <div {...sheet.handleProps} {...baseStyle({ shrink: 0, touchAction: "none", userSelect: "none", cursor: below ? { default: "grab", press: "grabbing" } : undefined })}>
        {below && <div aria-hidden="true" {...baseStyle({ w: 36, h: 5, r: "full", bg: "line-control", mx: "auto", mt: 8, mb: 4 })} />}
        <Head title={title} titleId={sheet.titleId} onClose={onClose} center={below} />
      </div>
      <div {...sheet.bodyProps} {...baseStyle({ grow: 1, minH: 0, px: 24, pt: 4, pb: 24, overflowY: "auto", overscrollBehavior: "contain" })}>
        {description && <p id={sheet.descriptionId} {...baseStyle({ m: 0, mb: 16, color: "ink-secondary" })}>{description}</p>}
        {children}
      </div>
      {footer && <footer {...baseStyle({ display: "flex", justifyContent: "flex-end", gap: 8, shrink: 0, px: 24, pt: 14, pb: 18, borderT: "line" })}>{footer}</footer>}
    </dialog>
  );
}
