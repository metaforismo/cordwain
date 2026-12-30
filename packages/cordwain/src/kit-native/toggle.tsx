import { Button, type ButtonProps } from "./button";
import { IconButton } from "./icon-button";

export interface ToggleProps extends Omit<ButtonProps, "variant" | "pressed" | "onClick"> {
  /** The current selection. */
  readonly pressed: boolean;
  /** Receives the requested selection. */
  readonly onChange: (pressed: boolean) => void;
  /** Spoken name for an icon-only toggle. */
  readonly label?: string;
}

export function Toggle({ label, pressed, onChange, children, icon, ...rest }: ToggleProps) {
  const flip = () => onChange(!pressed);
  if (label !== undefined) return <IconButton {...rest} pressed={pressed} label={label} onClick={flip}>{icon ?? children}</IconButton>;
  return <Button {...rest} variant="quiet" pressed={pressed} icon={icon} onClick={flip}>{children}</Button>;
}
