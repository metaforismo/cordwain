/** The shape of what a phone host draws with, as far as the kit uses it. `platform.ts` and `platform-welt.tsx` give it. */
import type { ComponentType, ReactNode, Ref } from "react";

export type StyleInput = object | false | null | undefined | readonly StyleInput[];
export interface Insets { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export interface LayoutEvent { readonly nativeEvent: { readonly layout: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } } }
export interface HostPressEvent { readonly nativeEvent?: unknown }
export interface ActionEvent { readonly nativeEvent: { readonly actionName: string } }
export interface KeyEvent { readonly nativeEvent: { readonly key: string } }
export interface ScrollEvent { readonly nativeEvent: { readonly contentOffset: { readonly x: number; readonly y: number }; readonly contentSize: { readonly width: number; readonly height: number }; readonly layoutMeasurement: { readonly width: number; readonly height: number } } }
/** What a ref to a drawn view can do. Each host has its own part of it. */
export interface HostHandle {
  focus?(): void;
  blur?(): void;
  scrollTo?(to: { readonly x?: number; readonly y?: number; readonly animated?: boolean }): void;
  measureInWindow?(done: (x: number, y: number, width: number, height: number) => void): void;
}

export interface ModalHostProps extends HostProps {
  readonly visible?: boolean;
  readonly transparent?: boolean;
  readonly statusBarTranslucent?: boolean;
  readonly onRequestClose?: () => void;
}

export interface FingerEvent { readonly nativeEvent: { readonly pageX: number; readonly pageY: number } }
export interface OverlayEvents {
  readonly onAccessibilityEscape?: () => void;
  readonly onTouchStart?: (event: FingerEvent) => void;
  readonly onTouchMove?: (event: FingerEvent) => void;
  readonly onTouchCancel?: () => void;
}
export interface HostProps {
  readonly ref?: Ref<HostHandle> | undefined;
  readonly children?: ReactNode;
  readonly style?: StyleInput;
  readonly testID?: string | undefined;
  readonly id?: string | undefined;
  readonly role?: string | undefined;
  readonly accessible?: boolean | undefined;
  readonly accessibilityRole?: string | undefined;
  readonly accessibilityLabel?: string | undefined;
  readonly accessibilityHint?: string | undefined;
  readonly accessibilityState?: { readonly disabled?: boolean; readonly selected?: boolean; readonly checked?: boolean | "mixed"; readonly busy?: boolean; readonly expanded?: boolean } | undefined;
  readonly accessibilityValue?: { readonly min: number; readonly max: number; readonly now: number; readonly text: string };
  readonly accessibilityActions?: readonly { readonly name: string; readonly label?: string }[] | undefined;
  readonly onAccessibilityAction?: ((event: ActionEvent) => void) | undefined;
  readonly accessibilityElementsHidden?: boolean | undefined;
  readonly accessibilityViewIsModal?: boolean | undefined;
  readonly importantForAccessibility?: "auto" | "yes" | "no" | "no-hide-descendants" | undefined;
  readonly "aria-label"?: string | undefined;
  readonly "aria-labelledby"?: string | undefined;
  readonly "aria-describedby"?: string | undefined;
  readonly "aria-busy"?: boolean | undefined;
  readonly "aria-checked"?: boolean | "mixed" | undefined;
  readonly "aria-disabled"?: boolean | undefined;
  readonly "aria-expanded"?: boolean | undefined;
  readonly "aria-selected"?: boolean | undefined;
  readonly "aria-hidden"?: boolean | undefined;
  readonly "aria-live"?: "polite" | "assertive" | "off" | undefined;
  readonly "aria-valuemin"?: number | undefined;
  readonly "aria-valuemax"?: number | undefined;
  readonly "aria-valuenow"?: number | undefined;
  readonly "aria-valuetext"?: string | undefined;
  readonly pointerEvents?: "auto" | "none" | "box-none" | "box-only" | undefined;
  readonly hitSlop?: Partial<Insets> | undefined;
  readonly onLayout?: ((event: LayoutEvent) => void) | undefined;
  readonly collapsable?: boolean | undefined;
}
export interface TextHostProps extends HostProps {
  readonly numberOfLines?: number | undefined;
  readonly ellipsizeMode?: "head" | "middle" | "tail" | "clip" | undefined;
  readonly selectable?: boolean | undefined;
  readonly onPress?: ((event: HostPressEvent) => void) | undefined;
}
export interface PressableHostProps extends Omit<HostProps, "style"> {
  readonly style?: StyleInput | ((state: { readonly pressed: boolean }) => StyleInput);
  readonly disabled?: boolean | undefined;
  readonly focusable?: boolean | undefined;
  readonly onPress?: ((event: HostPressEvent) => void) | undefined;
  readonly onPressIn?: ((event: HostPressEvent) => void) | undefined;
  readonly onPressOut?: ((event: HostPressEvent) => void) | undefined;
  readonly onLongPress?: ((event: HostPressEvent) => void) | undefined;
  readonly onHoverIn?: (() => void) | undefined;
  readonly onHoverOut?: (() => void) | undefined;
  readonly onFocus?: (() => void) | undefined;
  readonly onBlur?: (() => void) | undefined;
}
export interface InputHostProps extends HostProps {
  readonly clearButtonMode?: "while-editing" | "never" | undefined;
  readonly keyboardType?: string;
  readonly returnKeyType?: string;
  readonly onSelectionChange?: (event: { nativeEvent: { selection: { start: number; end: number } } }) => void;
  readonly value?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly placeholderTextColor?: string | undefined;
  readonly selectionColor?: string | undefined;
  readonly cursorColor?: string | undefined;
  readonly editable?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
  readonly secureTextEntry?: boolean | undefined;
  readonly inputMode?: "none" | "text" | "decimal" | "numeric" | "tel" | "search" | "email" | "url" | undefined;
  readonly autoComplete?: string | undefined;
  readonly textContentType?: string | undefined;
  readonly autoCapitalize?: "none" | "sentences" | "words" | "characters" | undefined;
  readonly autoCorrect?: boolean | undefined;
  readonly spellCheck?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly maxLength?: number | undefined;
  readonly multiline?: boolean | undefined;
  readonly scrollEnabled?: boolean | undefined;
  readonly caretHidden?: boolean | undefined;
  readonly selection?: { readonly start: number; readonly end: number } | undefined;
  readonly enterKeyHint?: "done" | "go" | "next" | "search" | "send" | "enter" | "previous" | undefined;
  readonly submitBehavior?: "submit" | "blurAndSubmit" | "newline" | undefined;
  readonly onChangeText?: ((text: string) => void) | undefined;
  readonly onSubmitEditing?: (() => void) | undefined;
  readonly onFocus?: (() => void) | undefined;
  readonly onBlur?: (() => void) | undefined;
  readonly onKeyPress?: ((event: KeyEvent) => void) | undefined;
  readonly onContentSizeChange?: ((event: { readonly nativeEvent: { readonly contentSize: { readonly width: number; readonly height: number } } }) => void) | undefined;
}
export interface ScrollHostProps extends HostProps {
  readonly scrollEnabled?: boolean;
  readonly horizontal?: boolean | undefined;
  readonly contentContainerStyle?: StyleInput;
  readonly keyboardShouldPersistTaps?: "always" | "never" | "handled" | undefined;
  readonly showsVerticalScrollIndicator?: boolean | undefined;
  readonly showsHorizontalScrollIndicator?: boolean | undefined;
  readonly scrollEventThrottle?: number | undefined;
  readonly onScroll?: ((event: ScrollEvent) => void) | undefined;
  readonly onContentSizeChange?: ((width: number, height: number) => void) | undefined;
}
export interface ImageHostProps extends HostProps {
  readonly source: { readonly uri: string } | number;
  readonly onError?: (() => void) | undefined;
  readonly resizeMode?: "cover" | "contain" | "stretch" | "center" | undefined;
}
export interface SwitchHostProps extends HostProps {
  readonly value: boolean;
  readonly disabled?: boolean | undefined;
  readonly onValueChange?: ((value: boolean) => void) | undefined;
  readonly trackColor?: { readonly false?: string; readonly true?: string } | undefined;
}

/** A finger that takes hold of something. Distances from where it went down, speeds in points for a millisecond. */
export interface DragHandlers {
  readonly enabled: boolean;
  /** Which way it goes. A move across the other way stays with what scrolls. */
  readonly axis: "x" | "y";
  /** Takes the finger already when it comes down, as a slider does. */
  readonly immediate?: boolean;
  readonly singleTouch?: boolean;
  readonly canYield?: () => boolean;
  /** Where it came down, inside the view. */
  onStart(at: { readonly x: number; readonly y: number }): void;
  onMove(move: { readonly dx: number; readonly dy: number }): void;
  onEnd(end: { readonly dx: number; readonly dy: number; readonly vx: number; readonly vy: number; readonly cancelled: boolean }): void;
}
export type LoopProps = HostProps & { readonly kind: "spin" | "pulse" };
export interface MovingProps extends HostProps {
  /** Where it should be: an offset in points, or a size. */
  readonly to: { readonly x?: number; readonly y?: number; readonly scale?: number; readonly opacity?: number; readonly width?: number };
  /** There at once, as under a finger. */
  readonly instant?: boolean | undefined;
}

export type Host<P> = ComponentType<P>;
