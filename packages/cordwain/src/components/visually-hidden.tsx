import type { ReactNode } from "react";
import { hidden } from "./look";

/** Text only for screen readers. */
export const VisuallyHidden = ({ children }: { readonly children: ReactNode }) => <span {...hidden}>{children}</span>;
