import { baseStyle } from "../style";

/** Pieces of look that several components of the phone kit share. `docs/look.md` says what they are for. */

export const focusRing = baseStyle({ outline: { default: "none", focus: "ring focus" }, outlineOffset: { focus: 2 } });

/** What is pressed gives a little: it goes down onto its edge. */
export const give = baseStyle({ translate: { press: { default: "0 1px", reduced: "0 0" } }, scale: { press: { default: 0.985, reduced: 1 } } });

/** The box of everything people write into. */
export const well = baseStyle({
  border: { default: "edge line-control", focus: "edge focus", invalid: "edge danger" },
  r: "md", bg: "overlay", shadow: "groove",
  outline: { default: "none", focus: "1px focus", invalid: { focus: "1px danger" } },
});
/** What is typed, and what stands for it until then. */
export const typed = baseStyle({ color: "ink", text: "input" });
export const faint = baseStyle({ color: "ink-tertiary" });
export const thread = baseStyle({ color: "thread" });
export const dim = baseStyle({ opacity: { disabled: 0.45 } });
export const fill = baseStyle({ position: "absolute", inset: 0 });
export const grows = baseStyle({ grow: 1, shrink: 1, minW: 0 });
export const flex = baseStyle({ grow: 1 });
export const line = baseStyle({ flexDirection: "row", alignItems: "center" });
/** There for a screen reader and for nobody else. Not see-through, which would hide it from the reader too. */
export const unseen = baseStyle({ position: "absolute", size: 1, overflow: "hidden", color: "transparent" });
