import { memo } from "react";
import { Area, type AreaProps } from "./area";
import { Field, type FieldBase } from "./field";
import { counted } from "./text-field";

export interface TextAreaProps extends FieldBase, Omit<AreaProps, "style"> {
  readonly limit?: number;
}

export const TextArea = /* @__PURE__ */ memo(function TextArea({ name, label, hideLabel, hint, optional, style, error, aside, limit, ...rest }: TextAreaProps) {
  return <Field {...{ name, label, hideLabel, hint, optional, style }} {...counted(rest.value, limit, error, aside)} required={rest.required}>
    <Area {...rest} />
  </Field>;
});
