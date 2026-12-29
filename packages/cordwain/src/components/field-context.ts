import { createContext, use } from "react";

/** What a field tells the control inside it. */
export interface FieldState {
  readonly id: string;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  readonly labelId: string;
  readonly required: boolean;
}
export const FieldContext = createContext<FieldState | null>(null);

/** Name, description and state for a control inside a `Field`. What the control says itself comes first. */
export function useField(own: { readonly id?: string | undefined; readonly "aria-label"?: string | undefined; readonly "aria-describedby"?: string | undefined }) {
  const field = use(FieldContext);
  return {
    id: own.id ?? field?.id,
    "aria-labelledby": own["aria-label"] === undefined ? field?.labelId : undefined,
    "aria-describedby": own["aria-describedby"] ?? field?.describedBy,
    "aria-invalid": field?.invalid || undefined,
    "aria-required": field?.required || undefined,
  };
}
