import { baseStyle } from "../style";

/** Pieces of look that several components share. */

export const focusRing = baseStyle({ outline: { default: "none", focus: "2px focus" }, outlineOffset: { focus: 2 } });

/** The panel of menus, lists and popovers. It appears where it was asked for, and leaves quickly. */
export const panel = baseStyle({
  display: { default: "none", open: "block" }, position: "fixed", inset: "auto", m: 0, p: 4, minW: 0, maxW: "min(420px, calc(100vw - 16px))",
  bg: "overlay", color: "ink", border: "line-strong", r: "md", shadow: "float",
  // A child of whatever opened it, so nothing of that may shine through.
  text: "body", textAlign: "start", whiteSpace: "normal", letterSpacing: "normal", textTransform: "none", cursor: "default", userSelect: "none",
  overflowX: "hidden", overflowY: "auto", overscrollBehavior: "contain",
  outline: "none",
  opacity: { default: 0, open: { default: 1, enter: 0 } },
  scale: { default: 1, open: { default: 1, enter: 0.97 } },
  transition: "opacity, scale, display, overlay", transitionBehavior: "allow-discrete",
  duration: { default: "press", open: "fast" }, ease: "out",
});

/** One line of a menu or a list. */
export const row = baseStyle({
  position: "relative", display: "flex", alignItems: "center", gap: 8, w: "100%", minH: "md", px: 8, py: 3,
  r: "sm", border: 0, bg: "transparent", color: "ink", textAlign: "start", cursor: "default", outline: "none",
  scrollMarginBlock: 4,
});

export const quiet = baseStyle({ color: "ink-tertiary" });

export const hidden = baseStyle({
  position: "absolute", size: 1, m: -1, p: 0, border: 0, overflow: "hidden", whiteSpace: "nowrap", clipPath: "inset(50%)",
});

/** The native control, invisible on top of the drawn one: it brings the keys, the form, the touch and the screen reader. */
export const nativeOver = baseStyle({ position: "absolute", inset: 0, size: "100%", m: 0, opacity: 0, cursor: { default: "pointer", disabled: "not-allowed" }, appearance: "none" });
