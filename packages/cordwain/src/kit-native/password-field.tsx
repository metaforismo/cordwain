import { FormContext } from "./form-context";
import { memo, useContext } from "react";
import { useState } from "react";
import { TextField, type TextFieldProps } from "./text-field";
import { IconButton } from "./icon-button";
import { EyeIcon, EyeOffIcon } from "./icons";

export interface PasswordFieldProps extends Omit<TextFieldProps, "type" | "start" | "end" | "limit" | "secureTextEntry"> {
  readonly fresh?: boolean;
}

export const PasswordField = /* @__PURE__ */ memo(function PasswordField({ fresh, onSelectionChange, onSubmitEditing, selection, ...rest }: PasswordFieldProps) {
  const form = useContext(FormContext);
  const [shown, show] = useState(false);
  const [caret, move] = useState(selection);
  return <TextField autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false}
    {...rest} type={shown ? "text" : "password"} secureTextEntry={!shown}
    selection={selection ?? caret} onSelectionChange={event => {
      move(event.nativeEvent.selection);
      onSelectionChange?.(event);
    }}
    onBlur={() => { show(false); rest.onBlur?.(); }}
    onSubmitEditing={form && !onSubmitEditing ? undefined : () => { show(false); onSubmitEditing?.(); }}
    end={<IconButton size="sm" label={shown ? "Hide password" : "Show password"}
      disabled={rest.disabled || rest.busy} onClick={() => show(!shown)}>
      {shown ? <EyeOffIcon /> : <EyeIcon />}
    </IconButton>} />;
});
