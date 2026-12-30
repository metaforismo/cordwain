import { memo } from "react";
import type { ReactNode } from "react";
import { Input, type InputProps } from "./input";
import { InputGroup } from "./input-group";
import { Field, type FieldBase } from "./field";

export interface TextFieldProps extends FieldBase, Omit<InputProps, "style"> {
  readonly start?: ReactNode;
  readonly end?: ReactNode;
  readonly limit?: number;
}

export function counted(value: string, limit: number | undefined, error: FieldBase["error"], aside: ReactNode) {
  if (limit === undefined) return { error, aside };
  const n = [...value].length;
  const over = n - limit;
  return {
    error: error ?? (over > 0 ? over + (over === 1 ? " character" : " characters") + " too many." : undefined),
    aside: aside ?? n + " of " + limit,
  };
}

export const TextField = /* @__PURE__ */ memo(function TextField({ name, label, hideLabel, hint, optional, style, error, aside, start, end, limit, ...rest }: TextFieldProps) {
  const input = <Input {...rest} />;
  return <Field {...{ name, label, hideLabel, hint, optional, style }} {...counted(rest.value, limit, error, aside)} required={rest.required}>
    {start === undefined && end === undefined ? input :
      <InputGroup start={start} end={end} invalid={rest["aria-invalid"]} disabled={rest.disabled}>{input}</InputGroup>}
  </Field>;
});
