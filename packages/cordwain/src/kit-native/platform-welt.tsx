import type { HostHandle } from "./host";
/**
 * Welt's phone host, with the names and props of React Native that the kit speaks. Welt draws less than React Native:
 * what it has no way to do is left out here and said in `docs/phone-kit.md`.
 */
import { useEffect, type ReactNode } from "react";
import {
  getNativeEnvironment, Image as WeltImage, Pressable as WeltPressable, ProgressView, Scroll, Switch as WeltSwitch, Text as WeltText,
  TextArea, TextField, useNativeEnvironment, View as WeltView,
} from "welt/native";
import { updateNativeEnv } from "../native";
import { kitError } from "./kit";
import type { DragHandlers, Host, HostProps, ImageHostProps, InputHostProps, Insets, LoopProps, MovingProps, PressableHostProps, ScrollHostProps, StyleInput, SwitchHostProps, TextHostProps } from "./host";

type Flat = Record<string, unknown>;

function flatten(style: StyleInput, into: Flat): Flat {
  if (Array.isArray(style)) for (const part of style as readonly StyleInput[]) flatten(part, into);
  else if (style) Object.assign(into, style);
  return into;
}

const NOT_DRAWN = ["borderStyle", "outlineWidth", "outlineColor", "outlineStyle", "outlineOffset", "fontVariant", "pointerEvents", "transform", "boxShadow"];
const SIDE_COLORS = ["borderTopColor", "borderBottomColor", "borderStartColor", "borderEndColor"];

/** React Native's style, in the words Welt has. */
export function weltStyle(style: StyleInput): Flat {
  const all = flatten(style, {});
  const rtl = getNativeEnvironment().isRTL;
  const out: Flat = {};
  for (const [key, value] of Object.entries(all)) {
    if (NOT_DRAWN.includes(key)) continue;
    if (SIDE_COLORS.includes(key)) out.borderColor = value;
    else if (/Start|^start$/.test(key)) out[key.replace("Start", rtl ? "Right" : "Left").replace(/^start$/, rtl ? "right" : "left")] = value;
    else if (/End|^end$/.test(key)) out[key.replace("End", rtl ? "Left" : "Right").replace(/^end$/, rtl ? "left" : "right")] = value;
    else out[key] = value;
  }
  for (const step of (all.transform as readonly Flat[] | undefined) ?? []) {
    for (const [name, value] of Object.entries(step)) {
      if (name === "scale") Object.assign(out, { scaleX: value, scaleY: value });
      else if (name === "rotate") out.rotateDeg = String(value).endsWith("rad") ? (Number.parseFloat(String(value)) * 180) / Math.PI : Number.parseFloat(String(value));
      else out[name] = value;
    }
  }
  const [shadow] = (all.boxShadow as readonly { inset?: boolean; blurRadius: number; color: string }[] | undefined) ?? [];
  if (shadow && !shadow.inset) Object.assign(out, { shadowColor: shadow.color, shadowOpacity: 1, shadowRadius: shadow.blurRadius });
  return out;
}

const spoken = (p: HostProps) => ({
  testID: p.testID,
  accessibilityLabel: p["aria-label"] ?? p.accessibilityLabel,
  accessibilityHint: p.accessibilityHint,
  accessibilityRole: p.accessibilityRole ?? p.role,
  accessibilityValue: p["aria-valuetext"] ?? (p["aria-valuenow"] === undefined ? undefined : String(p["aria-valuenow"])),
  accessibilityHidden: p["aria-hidden"] ?? p.accessibilityElementsHidden,
  accessibilityActions: p.accessibilityActions?.map((a) => a.name),
  onLayout: p.onLayout && ((e: { x: number; y: number; width: number; height: number }) => p.onLayout?.({ nativeEvent: { layout: e } })),
});

export function View(p: HostProps): ReactNode {
  return <WeltView {...spoken(p)} onPan={"onPan" in p ? p.onPan : undefined} style={weltStyle(p.style)}>{p.children}</WeltView>;
}
export function Text(p: TextHostProps): ReactNode {
  return <WeltText {...spoken(p)} style={weltStyle(p.style)} numberOfLines={p.numberOfLines} selectable={p.selectable} onPress={p.onPress}>{p.children}</WeltText>;
}
export function Pressable(p: PressableHostProps): ReactNode {
  const style = typeof p.style === "function" ? p.style({ pressed: false }) : p.style;
  return (
    <WeltPressable {...spoken(p)} style={weltStyle(style)} disabled={p.disabled} onPress={p.onPress && (() => p.onPress?.({}))} onLongPress={p.onLongPress && (() => p.onLongPress?.({}))}>
      {p.children}
    </WeltPressable>
  );
}
const KEYBOARDS = { email: "email", numeric: "number", decimal: "decimal", url: "url" } as const;
export function TextInput(p: InputHostProps): ReactNode {
  const Field = p.multiline ? TextArea : TextField;
  return (
    <Field
      {...spoken(p)}
      style={weltStyle(p.style)}
      value={p.value}
      placeholder={p.placeholder}
      secure={p.secureTextEntry}
      disabled={p.editable === false}
      keyboardType={KEYBOARDS[p.inputMode as keyof typeof KEYBOARDS] ?? "default"}
      returnKeyType={p.enterKeyHint === "enter" || p.enterKeyHint === "previous" ? "default" : p.enterKeyHint}
      onChangeText={p.onChangeText}
      onSubmitEditing={p.onSubmitEditing}
      onFocus={p.onFocus}
      onBlur={p.onBlur}
    />
  );
}
export function ScrollView(p: ScrollHostProps): ReactNode {
  return <Scroll {...spoken(p)} style={weltStyle(p.style)} horizontal={p.horizontal} scrollEnabled={p.scrollEnabled}>{p.children}</Scroll>;
}
export function Image(p: ImageHostProps): ReactNode {
  return <WeltImage {...spoken(p)} style={weltStyle(p.style)} source={typeof p.source === "object" ? p.source.uri : String(p.source)} resizeMode={p.resizeMode} />;
}
export function Switch(p: SwitchHostProps): ReactNode {
  return <WeltSwitch {...spoken(p)} style={weltStyle(p.style)} value={p.value} disabled={p.disabled} onValueChange={p.onValueChange} />;
}
export function ActivityIndicator(p: HostProps): ReactNode {
  return <ProgressView {...spoken(p)} style={weltStyle(p.style)} indeterminate />;
}
export const Modal = View;
export const needsPortalRoot = true;
export const focusedField = (): HostHandle | null => null;
export const listenBack = (_close: () => boolean) => ({ remove() {} });
export const SafeAreaView = View;
export const nativeSafeArea = null;

export const Platform = { get OS() { return getNativeEnvironment().platform; } };
export const I18nManager = { get isRTL() { return getNativeEnvironment().isRTL; } };
export const Appearance = { getColorScheme: () => getNativeEnvironment().colorScheme, addChangeListener: () => ({ remove() {} }) };
export const Dimensions = { get: () => ({ ...getNativeEnvironment().window, fontScale: getNativeEnvironment().fontScale }), addEventListener: () => ({ remove() {} }) };
export const PixelRatio = { getFontScale: () => getNativeEnvironment().fontScale };
export const AccessibilityInfo = { sendAccessibilityEvent(host: HostHandle, _: "focus") { host.focus?.(); }, announceForAccessibility(_: string) {}, isReduceMotionEnabled: async () => getNativeEnvironment().reduceMotion, addEventListener: () => ({ remove() {} }) };
export const Keyboard = { dismiss() {}, addListener: () => ({ remove() {} }) };
export const Linking = {
  async openURL(url: string): Promise<never> {
    throw kitError("CWK003", `Welt has no way yet to open ${url.slice(0, 80)} outside the app. Give <LinkProvider> a component that does.`);
  },
};
class WeltValue {
  constructor(private value: number) {}
  setValue(value: number) { this.value = value; }
  stopAnimation(done?: (value: number) => void) { done?.(this.value); }
  interpolate() { return {}; }
}

/** The kit's springs are not run here: Welt moves what is told to move, itself. */
export const Animated = {
  View,
  Value: WeltValue,
  spring: () => ({ start() {}, stop() {} }),
  timing: () => ({ start() {}, stop() {} }),
  loop: () => ({ start() {}, stop() {} }),
  sequence: () => ({ start() {}, stop() {} }),
};
export const PanResponder = { create: () => ({ panHandlers: {} }) };

export const useHostInsets: (() => Insets) | null = () => useNativeEnvironment().safeArea;

/** Welt tells of a change through a hook only, so the portal host, which is around everything, passes it on. */
export function useHostSync(): void {
  const env = useNativeEnvironment();
  useEffect(() => {
    updateNativeEnv({ scheme: env.colorScheme, fontScale: env.fontScale, rtl: env.isRTL, reducedMotion: env.reduceMotion, highContrast: env.highContrast, width: env.window.width, height: env.window.height });
  }, [env]);
}

export function useKeyboardHeight(): number {
  return useNativeEnvironment().keyboardHeight;
}

export function useDrag(drag: DragHandlers): object {
  const send = (e: { state: string; translationX: number; translationY: number; velocityX: number; velocityY: number }) => {
    if (!drag.enabled) return;
    if (e.state === "began") drag.onStart({ x: 0, y: 0 });
    else if (e.state === "changed") drag.onMove({ dx: e.translationX, dy: e.translationY });
    else drag.onEnd({ dx: e.translationX, dy: e.translationY, vx: e.velocityX / 1000, vy: e.velocityY / 1000, cancelled: e.state !== "ended" });
  };
  return { onPan: send };
}

/** Welt has no loop yet: the sign stands still, which is also what reduced motion asks for. */
export function Loop({ kind, ...p }: LoopProps): ReactNode {
  return <View {...p} />;
}

export const HostMoving: Host<MovingProps> | null = function Moving({ to, instant, style, children, ...rest }: MovingProps) {
  const transition = instant ? { kind: "none" } : { kind: "spring", response: 0.42, damping: 0.82 };
  return (
    <WeltView {...spoken(rest)} style={weltStyle([style, to.width === undefined ? null : { width: to.width }])} motion={{ translateX: to.x, translateY: to.y, scale: to.scale, opacity: to.opacity, transition }}>
      {children}
    </WeltView>
  );
};

export function watchForeground(change: (active: boolean) => void) {
  change(true);
  return () => {};
}
