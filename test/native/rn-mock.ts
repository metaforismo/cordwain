/** React Native as the phone kit sees it, drawn by the test renderer. What the system would be told is written down. */
import { createFallbackAnimated } from "../../packages/cordwain/src/native/motion";
import { makeHostComponent } from "./rn-test-renderer";

export const log = {
  announced: [] as string[],
  opened: [] as string[],
  focused: [] as string[],
  loops: 0,
  dismissed: 0,
  clear(): void {
    this.announced.length = this.opened.length = this.focused.length = 0;
    this.loops = this.dismissed = 0;
  },
};

const handle = (props: () => Record<string, unknown>) => ({
  focus() {
    log.focused.push(String(props().testID ?? props()["aria-label"] ?? props().accessibilityLabel ?? ""));
    (props().onFocus as (() => void) | undefined)?.();
  },
  blur() {
    (props().onBlur as (() => void) | undefined)?.();
  },
  scrollTo() {},
  measureInWindow(done: (x: number, y: number, width: number, height: number) => void) {
    done(10, 20, 300, 44);
  },
});

export const View = makeHostComponent("View", "rn-view", handle);
export const Text = makeHostComponent("Text", "rn-text", handle);
export const Pressable = makeHostComponent("Pressable", "rn-pressable", handle);
export const TextInput = makeHostComponent("TextInput", "rn-textinput", handle);
export const ScrollView = makeHostComponent("ScrollView", "rn-scrollview", handle);
export const Image = makeHostComponent("Image", "rn-image", handle);
export const Switch = makeHostComponent("Switch", "rn-switch", handle);
export const ActivityIndicator = makeHostComponent("ActivityIndicator", "rn-spinner", handle);
export const Modal = makeHostComponent("Modal", "rn-modal", handle);
export const SafeAreaView = makeHostComponent("SafeAreaView", "rn-safearea", handle);

const fallback = createFallbackAnimated();
const animation = () => ({
  start() {
    log.loops++;
  },
  stop() {
    log.loops--;
  },
});
class Value extends (fallback.Value as unknown as new (v: number) => { setValue(v: number): void; stopAnimation(done?: (v: number) => void): void; __getValue(): number }) {
  interpolate(range: object) {
    return { range };
  }
}
export const Animated = {
  View: makeHostComponent("Animated.View", "rn-animated-view", handle),
  Value,
  spring: fallback.spring,
  timing: fallback.timing,
  loop: animation,
  sequence: animation,
};

interface Gesture { dx: number; dy: number; vx: number; vy: number }
type Responder = Record<string, (event: { nativeEvent: { locationX: number; locationY: number } }, gesture: Gesture) => unknown>;
export const PanResponder = { create: (handlers: Responder) => ({ panHandlers: { responder: handlers } }) };

export const AccessibilityInfo = {
  announceForAccessibility: (text: string) => void log.announced.push(text),
  isReduceMotionEnabled: () => new Promise<boolean>(() => {}),
  addEventListener: () => ({ remove() {} }),
};
export const Keyboard = {
  listeners: new Map<string, (e: { endCoordinates: { height: number } }) => void>(),
  addListener(event: string, done: (e: { endCoordinates: { height: number } }) => void) {
    this.listeners.set(event, done);
    return { remove: () => void this.listeners.delete(event) };
  },
  dismiss: () => void log.dismissed++,
};
export const Linking = { openURL: async (url: string) => void log.opened.push(url) };
export const I18nManager = { isRTL: false };
export const Platform = { OS: "ios" };
export const Appearance = { getColorScheme: () => "light", addChangeListener: () => ({ remove() {} }) };
export const Dimensions = { get: () => ({ width: 390, height: 844, fontScale: 1 }), addEventListener: () => ({ remove() {} }) };
export const PixelRatio = { getFontScale: () => 1 };
