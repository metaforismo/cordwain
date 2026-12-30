// The part of React Native the kit uses, so that Cordwain builds without it installed. Apps bring their own types.
// `tsconfig.json` points "react-native" here.
import type { ComponentType } from "react";
import type { HostHandle, ModalHostProps, HostProps, ImageHostProps, InputHostProps, PressableHostProps, ScrollHostProps, SwitchHostProps, TextHostProps } from "./host";

export const View: ComponentType<HostProps>;
export const Text: ComponentType<TextHostProps>;
export const Pressable: ComponentType<PressableHostProps>;
export const TextInput: ComponentType<InputHostProps> & { State: { currentlyFocusedInput(): HostHandle | null } };
export const BackHandler: { addEventListener(event: "hardwareBackPress", fn: () => boolean): { remove(): void } };
export const ScrollView: ComponentType<ScrollHostProps>;
export const Image: ComponentType<ImageHostProps>;
export const Switch: ComponentType<SwitchHostProps>;
export const ActivityIndicator: ComponentType<HostProps & { readonly color?: string; readonly size?: "small" | "large" | number }>;
export const Modal: ComponentType<ModalHostProps>;
export const SafeAreaView: ComponentType<HostProps>;

interface AnimatedValue {
  setValue(value: number): void;
  stopAnimation(done?: (value: number) => void): void;
  interpolate(range: { readonly inputRange: readonly number[]; readonly outputRange: readonly (number | string)[] }): object;
}
interface Animation { start(done?: (result: { readonly finished: boolean }) => void): void; stop(): void }
export const Animated: {
  readonly View: ComponentType<HostProps>;
  readonly Value: new (initial: number) => AnimatedValue;
  spring(value: unknown, config: object): Animation;
  timing(value: unknown, config: { readonly toValue: number; readonly duration: number; readonly easing?: (t: number) => number; readonly useNativeDriver: boolean }): Animation;
  loop(animation: Animation): Animation;
  sequence(animations: readonly Animation[]): Animation;
};
interface Gesture { readonly numberActiveTouches: number; readonly dx: number; readonly dy: number; readonly vx: number; readonly vy: number }
interface Touch { readonly nativeEvent: { readonly locationX: number; readonly locationY: number } }
export const PanResponder: {
  create(handlers: Readonly<Record<string, (event: Touch, gesture: Gesture) => unknown>>): { readonly panHandlers: object };
};
export type HostInstance = object;
export const AccessibilityInfo: {
  sendAccessibilityEvent(host: HostInstance, eventType: 'focus'): void;
  announceForAccessibility(text: string): void;
  isReduceMotionEnabled(): Promise<boolean>;
  addEventListener(event: "reduceMotionChanged", done: (enabled: boolean) => void): { remove(): void };
};
export const Keyboard: {
  addListener(event: string, done: (e: { readonly endCoordinates: { readonly height: number } }) => void): { remove(): void };
  dismiss(): void;
};
export const Linking: { openURL(url: string): Promise<unknown> };
export const I18nManager: { readonly isRTL: boolean };
export const Platform: { readonly OS: string };
export const Appearance: { getColorScheme(): string | null | undefined; addChangeListener(done: (e: { readonly colorScheme?: string | null }) => void): { remove(): void } };
export const Dimensions: {
  get(of: "window" | "screen"): { readonly width: number; readonly height: number; readonly fontScale?: number };
  addEventListener(event: "change", done: (e: { readonly window: { readonly width: number; readonly height: number; readonly fontScale?: number } }) => void): { remove(): void };
};
export const PixelRatio: { getFontScale(): number };
export const AppState: {
  readonly currentState: string | null;
  addEventListener(event: "change", listener: (state: string) => void): { remove(): void };
};
