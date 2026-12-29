import { useId, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { FieldContext, useField, type FieldState } from "./field-context";
import { WarnIcon } from "./icons";
import { Area, Input, type AreaProps, type InputProps } from "./input";
import { hidden } from "./look";

export { useField };

export interface FieldBase extends Classes {
  readonly label: string;
  /** For a label the layout already gives in another way. */
  readonly hideLabel?: boolean;
  readonly hint?: ReactNode;
  /** What is wrong and how to fix it. Read out when it appears. */
  readonly error?: string | null | undefined;
  /** Beside the label, for what may be left out. */
  readonly optional?: boolean;
  /** At the end of the label's line: a link, a counter. */
  readonly aside?: ReactNode;
}
export type FieldProps = FieldBase & { readonly required?: boolean } &
  (
    | { /** Any control of the kit. */ readonly children: ReactNode; /** Several lines instead of one. */ readonly multiline?: undefined }
    | ({ readonly children?: undefined; readonly multiline?: false } & Omit<InputProps, "className" | "style">)
    | ({ readonly children?: undefined; readonly multiline: true } & Omit<AreaProps, "className" | "style">)
  );

/** A label, a control, and what there is to say about it. Without children it is a text field. */
export function Field({ label, hideLabel = false, hint, error, optional = false, aside, className, style, ...rest }: FieldProps) {
  const auto = useId();
  const own = "id" in rest && rest.id ? rest.id : auto;
  const note = error ? `${own}e` : hint ? `${own}h` : undefined;
  const context: FieldState = { id: own, describedBy: note, invalid: Boolean(error), labelId: `${own}l`, required: rest.required ?? false };
  return (
    <div {...baseStyle({ display: "grid", columns: "minmax(0, 1fr)", gap: 5, alignContent: "start", minW: 0 }, { className, style })}>
      <div {...(hideLabel ? hidden : baseStyle({ display: "flex", flexWrap: "wrap", alignItems: "baseline", gapX: 8, minW: 0 }))}>
        <label id={context.labelId} htmlFor={own} {...labelLook}>{label}</label>
        {optional && <span {...baseStyle({ text: "caption", color: "ink-tertiary" })}>Optional</span>}
        {aside && <span {...baseStyle({ ms: "auto", text: "caption", color: "ink-tertiary" })}><bdi>{aside}</bdi></span>}
      </div>
      <FieldContext value={context}>{rest.children !== undefined ? rest.children : <Text {...rest} />}</FieldContext>
      {hint && !error && <div id={`${own}h`} {...baseStyle({ text: "caption", color: "ink-tertiary", textWrap: "pretty" })}>{hint}</div>}
      <div role="alert" {...baseStyle({ display: error ? "flex" : "none", gap: 5, text: "caption", color: "danger" })} id={`${own}e`}>
        {error && (
          <>
            <WarnIcon />
            <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}>{error}</span>
          </>
        )}
      </div>
    </div>
  );
}

export const labelLook = baseStyle({ text: "label", color: "ink", minW: 0, overflowWrap: "anywhere" });

function Text({ multiline, children: _, ...rest }: Exclude<Omit<FieldProps, keyof FieldBase>, { children: ReactNode }>) {
  return multiline ? <Area {...(rest as AreaProps)} /> : <Input {...(rest as InputProps)} />;
}
