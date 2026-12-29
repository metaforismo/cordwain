import type { LabelHTMLAttributes, ReactNode, Ref } from "react";
import { baseStyle } from "../style";
import { labelLook } from "./field";

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  readonly ref?: Ref<HTMLLabelElement>;
  readonly children: ReactNode;
}

/** The name of a control that is written apart from it. Around or beside a control, `Field` is the better choice. */
export const Label = ({ className, style, ...rest }: LabelProps) => <label {...rest} {...baseStyle(labelLook, { className, style })} />;
