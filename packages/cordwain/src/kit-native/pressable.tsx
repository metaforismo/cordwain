import type { ReactNode, Ref } from "react";
import { Pressable as HostPressable } from "#platform";
import type { Compiled } from "./box";
import type { HostHandle, HostPressEvent, PressableHostProps, StyleInput } from "./host";
import { click, FOCUS, HOVER, useTouch, type ClickEvent } from "./kit";

export interface PressState {
  readonly pressed: boolean;
  readonly hovered: boolean;
  readonly focused: boolean;
}

export interface PressableProps extends Omit<PressableHostProps, "style" | "children" | "onPress">, Compiled {
  readonly ref?: Ref<HostHandle> | undefined;
  readonly onClick?: (event: ClickEvent) => void;
  /** Also heard: the name React Native gives it. */
  readonly onPress?: (event: HostPressEvent) => void;
  readonly children?: ReactNode | ((state: PressState) => ReactNode);
  readonly style?: StyleInput | ((state: PressState) => StyleInput);
}

/** Something to press that has no look of its own. It says whether it is pressed, hovered or focused. */
export function Pressable({ onClick, onPress, disabled = false, children, style, onHoverIn, onHoverOut, onFocus, onBlur, __cw, __slots, __motion, ...rest }: PressableProps): ReactNode {
  const touch = useTouch();
  const tell = (pressed: boolean): PressState => ({ pressed: pressed && !disabled, hovered: !disabled && (touch.state & HOVER) !== 0, focused: (touch.state & FOCUS) !== 0 });
  return (
    <HostPressable
      role="button"
      {...rest}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      onHoverIn={() => (touch.handlers.onHoverIn(), onHoverIn?.())}
      onHoverOut={() => (touch.handlers.onHoverOut(), onHoverOut?.())}
      onFocus={() => (touch.handlers.onFocus(), onFocus?.())}
      onBlur={() => (touch.handlers.onBlur(), onBlur?.())}
      onPress={disabled ? undefined : (e) => (onPress?.(e), onClick?.(click(e)))}
      style={typeof style === "function" ? ({ pressed }) => style(tell(pressed)) : style}
    >
      {typeof children === "function" ? children(tell(false)) : children}
    </HostPressable>
  );
}
