/** The only file of the phone kit that knows where its views come from. This is React Native's; Welt's is `platform-welt.tsx`. */
import { createElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo, ActivityIndicator, Animated, Appearance, AppState, BackHandler, Dimensions, I18nManager, Image, Keyboard, Linking, Modal, PanResponder, PixelRatio,
  Platform, Pressable, SafeAreaView, ScrollView, Switch, Text, TextInput, View,
} from "react-native";
import type { DragHandlers, Host, HostProps, Insets, LoopProps, MovingProps } from "./host";

export { AccessibilityInfo, ActivityIndicator, Animated, Appearance, Dimensions, I18nManager, Image, Keyboard, Linking, Modal, PixelRatio, Platform, Pressable, SafeAreaView, ScrollView, Switch, Text, TextInput, View };

export const needsPortalRoot = false;
export const focusedField = () => TextInput.State.currentlyFocusedInput();
export const listenBack = (close: () => boolean) => BackHandler.addEventListener("hardwareBackPress", close);

declare const require: (id: string) => unknown;
interface SafeAreaModule {
  readonly SafeAreaView: Host<HostProps & { readonly edges?: readonly (keyof Insets)[] }>;
}
const isSafeAreaModule = (value: unknown): value is SafeAreaModule => typeof value === "object" && value !== null && "SafeAreaView" in value;

/** The safe area of `react-native-safe-area-context` where the app has it. */
function lookSafeArea(): SafeAreaModule | null {
  try {
    const found = require("react-native-safe-area-context");
    return isSafeAreaModule(found) ? found : null;
  } catch {
    return null;
  }
}
export const nativeSafeArea: Host<HostProps & { readonly edges?: readonly (keyof Insets)[] }> | null = lookSafeArea()?.SafeAreaView ?? null;

/** Insets the host knows by itself. React Native does not, so `SafeArea` measures them. */
export const useHostInsets: (() => Insets) | null = null;
/** A host that tells of its changes through a hook passes them on here. React Native's listeners are wired up in `kit.ts`. */
export const useHostSync: (() => void) | null = null;

/** Handlers for a view that a finger can take along. */
export function useDrag(drag: DragHandlers): object {
  const latest = useRef(drag);
  latest.current = drag;
  return useMemo(() => {
    const wants = (_: unknown, g: { readonly dx: number; readonly dy: number }) => {
      const d = latest.current;
      const [along, across] = d.axis === "x" ? [g.dx, g.dy] : [g.dy, g.dx];
      return d.enabled && Math.abs(along) > 4 && Math.abs(along) > Math.abs(across);
    };
    const end = (cancelled: boolean) => (_: unknown, g: { readonly dx: number; readonly dy: number; readonly vx: number; readonly vy: number }) =>
      latest.current.onEnd({ dx: g.dx, dy: g.dy, vx: g.vx, vy: g.vy, cancelled });
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.enabled && Boolean(latest.current.immediate),
      onStartShouldSetPanResponderCapture: () => latest.current.enabled && Boolean(latest.current.immediate),
      onMoveShouldSetPanResponder: wants,
      // A press underneath gives way once the finger is clearly dragging.
      onMoveShouldSetPanResponderCapture: wants,
      onPanResponderGrant: (event) => latest.current.onStart({ x: event.nativeEvent.locationX, y: event.nativeEvent.locationY }),
      onPanResponderMove: (event, g) => {
        if (latest.current.singleTouch && g.numberActiveTouches > 1) end(true)(event, g);
        else latest.current.onMove({ dx: g.dx, dy: g.dy });
      },
      onPanResponderRelease: end(false),
      onPanResponderTerminate: end(true),
      onPanResponderTerminationRequest: () => latest.current.canYield?.() ?? false,
    }).panHandlers;
  }, []);
}

/** Turns or fades for as long as it is there. */
export function Loop({ kind, children, style, ...rest }: LoopProps): ReactNode {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const spin = kind === "spin";
    const run = Animated.loop(
      spin
        ? Animated.timing(value, { toValue: 1, duration: 900, easing: (t) => t, useNativeDriver: true })
        : Animated.sequence([
            Animated.timing(value, { toValue: 1, duration: 800, useNativeDriver: true }),
            Animated.timing(value, { toValue: 0, duration: 800, useNativeDriver: true }),
          ]),
    );
    run.start();
    return () => run.stop();
  }, [kind, value]);
  const moving = kind === "spin"
    ? { transform: [{ rotate: value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }
    : { opacity: value.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }) };
  return createElement(Animated.View, { ...rest, style: [style, moving] }, children);
}

/** A host that moves by itself does it here. React Native's `Animated` is driven from `motion.tsx` instead. */
export const HostMoving: Host<MovingProps> | null = null;

/** How much of the bottom of the screen the keyboard covers. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

export function watchForeground(change: (active: boolean) => void) {
  change(AppState.currentState == null || AppState.currentState === "active");
  const subscription = AppState.addEventListener("change", state => change(state === "active"));
  return () => subscription.remove();
}
