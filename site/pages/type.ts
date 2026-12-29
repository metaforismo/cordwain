import type { ReactNode } from "react";

/** One page of the gallery. `site/tools/pages.ts` reads the words and the source of the examples straight from the file. */
export interface Page {
  /** More of the kit's parts that this page is about. */
  readonly parts?: readonly string[];
  /** When to take it, and when something else. */
  readonly when: string;
  /** The live example. Its source is what the page shows. */
  Show(): ReactNode;
  readonly keys?: readonly (readonly [keys: string, does: string])[];
  /** What a screen reader says. */
  readonly reads: string;
  readonly yes: Picture;
  readonly no: Picture;
}
export interface Picture {
  readonly say: string;
  Show(): ReactNode;
}
export type Pages = Readonly<Record<string, Page>>;
