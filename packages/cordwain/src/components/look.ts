import { baseStyle } from "../style";

/** Pieces of look that several components share. */

export const focusRing = baseStyle({ outline: { default: "none", focus: "ring focus" }, outlineOffset: { focus: 2 } });

/** What is pressed gives a little: it goes down onto its edge. */
export const give = baseStyle({
  translate: { default: "0 0", press: { default: "0 1px", reduced: "0 0" } }, scale: { default: 1, press: { default: 0.985, reduced: 1 } },
  touchAction: "manipulation", userSelect: "none",
});

/** A seam that is sewn: the thread, stitch by stitch, or one line where the system decides the colours. For the place where someone is, and for how far they are. */
export const sewn = baseStyle({ bg: { forcedColors: "thread" }, backgroundImage: "linear-gradient(105deg, $thread $width-stitch, transparent 0)", backgroundSize: "$width-pitch 100%", backgroundRepeat: "round" });
/** The same seam from top to bottom. */
export const sewnDown = baseStyle({ bg: { forcedColors: "thread" }, backgroundImage: "linear-gradient(165deg, $thread $width-stitch, transparent 0)", backgroundSize: "100% $width-pitch", backgroundRepeat: "round" });
/** The holes that wait for the thread. */
export const pricked = baseStyle({ backgroundImage: "radial-gradient(circle, $line-control $width-hole, transparent calc($width-hole * 1.45))", backgroundSize: "$width-pitch 100%", backgroundRepeat: "round" });

/** The panel of menus, lists and popovers. It appears where it was asked for, and leaves quickly. */
export const panel = baseStyle({
  display: { default: "none", open: "block" }, position: "fixed", inset: "auto", m: 0, p: 5, minW: 0, maxW: "min(420px, calc(100vw - 16px))",
  bg: "overlay", color: "ink", border: "line-strong", r: "calc($radius-sm * 1.7)", shadow: "float",
  // A child of whatever opened it, so nothing of that may shine through.
  text: "body", font: "ui", textAlign: "start", whiteSpace: "normal", letterSpacing: "normal", textTransform: "none", cursor: "default", userSelect: "none",
  overflowX: "hidden", overflowY: "auto", overscrollBehavior: "contain",
  outline: "none",
  opacity: { default: 0, open: { default: 1, enter: 0 } },
  scale: { default: 0.98, open: { default: 1, enter: 0.96 }, reduced: 1 },
  transition: "opacity, scale, display, overlay", transitionBehavior: "allow-discrete",
  duration: { default: "press", open: "fast" }, ease: "out",
});

/** One line of a menu or a list. */
export const row = baseStyle({
  position: "relative", display: "flex", alignItems: "center", gap: 10, w: "100%", minH: { default: 32, touch: 44 }, px: 9, py: 4,
  r: "sm", border: 0, bg: "transparent", color: "ink", textAlign: "start", cursor: "default", outline: "none",
  scrollMarginBlock: 5,
});

export const quiet = baseStyle({ color: "ink-tertiary" });

/** A heading in the display face. */
export const titled = baseStyle({ m: 0, font: "display", text: "title", color: "ink", textWrap: "balance", overflowWrap: "anywhere" });

/** The box of everything people write into. */
export const well = baseStyle({
  border: { default: "edge line-control", hover: "edge ink-tertiary", focus: "edge focus", within: "edge focus", invalid: "edge danger", disabled: "edge line-control" },
  r: "md", bg: "overlay", shadow: "groove", color: "ink", font: "inherit", text: "input",
  outline: { default: "none", focus: "1px focus", within: "1px focus", invalid: { focus: "1px danger", within: "1px danger" } },
  transition: "border-color", duration: "press",
});

export const hidden = baseStyle({
  position: "absolute", size: 1, m: -1, p: 0, border: 0, overflow: "hidden", whiteSpace: "nowrap", clipPath: "inset(50%)",
});

/** The native control, invisible on top of the drawn one: it brings the keys, the form, the touch and the screen reader. */
export const nativeOver = baseStyle({ position: "absolute", inset: 0, size: "100%", m: 0, opacity: 0, cursor: { default: "pointer", disabled: "not-allowed" }, appearance: "none" });
