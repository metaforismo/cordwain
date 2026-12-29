import type { ReactNode } from "react";
import { style } from "cordwain";

/** A part of a sheet, with its name in the margin. */
export const Part = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <section {...style({ display: "grid", columns: { default: "minmax(0,1fr)", md: "120px minmax(0,1fr)" }, gap: 20, py: 26, borderT: "line" })}>
    <h2 {...style({ m: 0, font: "display", text: "title" })}>{name}</h2>
    <div {...style({ display: "grid", gap: 16, minW: 0 })}>{children}</div>
  </section>
);
export const Line = ({ children, start = false }: { readonly children: ReactNode; readonly start?: boolean }) => (
  <div {...style({ display: "flex", flexWrap: "wrap", alignItems: start ? "flex-start" : "center", gap: 14, minW: 0 })}>{children}</div>
);
export const Sheet = ({ children }: { readonly children: ReactNode }) => <main {...style({ maxW: 1080, mx: "auto", px: 40, py: 20 })}>{children}</main>;
/** Holds an element in a state for the camera. */
export const Held = ({ state, children }: { readonly state: "hover" | "active" | "focus-visible"; readonly children: ReactNode }) => <span data-force={state} {...style({ display: "contents" })}>{children}</span>;
