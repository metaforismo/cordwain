import type { FormHTMLAttributes, ReactNode } from "react";
import { baseStyle } from "../style";
import type { FormState } from "../logic/form";
import { WarnIcon } from "./icons";
import { focusRing } from "./look";

export interface FormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit"> {
  /** From `useForm`. */
  readonly form: FormState;
  readonly children: ReactNode;
}

/** Fields that are sent together. What is wrong with all of it stands above them, and the focus goes to the first field that is wrong. */
export function Form({ form, children, className, style, ...rest }: FormProps) {
  const whole = form.errors[""];
  return (
    <form {...rest} ref={form.ref} noValidate aria-busy={form.busy || undefined} onSubmit={(e) => void form.submit(e)} {...baseStyle({ display: "grid", gap: 18, minW: 0, m: 0 }, { className, style })}>
      <div role="alert" {...baseStyle({ display: whole ? "block" : "none" })}>
        {whole && (
          <div data-form-error="" tabIndex={-1} {...baseStyle(focusRing, { display: "flex", gap: 10, px: 14, py: 11, r: "md", border: "edge danger", bg: "raised", color: "ink" })}>
            <span {...baseStyle({ color: "danger", mt: 2 })}><WarnIcon /></span>
            <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}>{whole}</span>
          </div>
        )}
      </div>
      {children}
    </form>
  );
}
