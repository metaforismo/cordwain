/** React Native as the phone kit sees it, drawn by the test renderer. What the system would be told is written down. */
import { createFallbackAnimated } from "../../packages/cordwain/src/native/motion";
import { makeHostComponent } from "./rn-test-renderer";

export const log = {
  scrolls: [] as number[],
  events: [] as {host: object; eventType: "focus"}[],
  positions: new Map<string, [number, number]>(),
  draws: new Map<string, number>(),
  announced: [] as string[],
  opened: [] as string[],
  focused: [] as string[],
  loops: 0,
  dismissed: 0,
  clear(): void {
    this.scrolls.length = 0;
    this.positions.clear(); this.draws.clear(); this.events.length = 0;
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
  scrollTo({ y }: { y: number }) { log.scrolls.push(y); },
  measureInWindow(done: (x: number, y: number, width: number, height: number) => void) {
    const [x,y] = log.positions.get(String(props().accessibilityLabel)) ?? [10,20];
    done(x, y, 300, 44);
  },
});

export const View = makeHostComponent("View", "rn-view", handle);
export const Text = makeHostComponent("Text", "rn-text", handle);
export const Pressable = makeHostComponent("Pressable", "rn-pressable", handle);
export const TextInput = makeHostComponent("TextInput", "rn-textinput", handle, props => {
  const name = String(props.accessibilityLabel);
  log.draws.set(name, (log.draws.get(name) ?? 0) + 1);
});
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
  sendAccessibilityEvent(host: object, eventType: "focus") { log.events.push({host,eventType}); },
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
  dismiss() { typing.current = null; log.dismissed++; },
};
export const Linking = { openURL: async (url: string) => void log.opened.push(url) };
export const I18nManager = { isRTL: false };
export const Platform = { OS: "ios" };
export const Appearance = { getColorScheme: () => "light", addChangeListener: () => ({ remove() {} }) };
export const Dimensions = { get: () => ({ width: 390, height: 844, fontScale: 1 }), addEventListener: () => ({ remove() {} }) };
export const PixelRatio = { getFontScale: () => 1 };

export const typing = { current: null as null | { focus(): void } };
Object.assign(TextInput, { State: { currentlyFocusedInput: () => typing.current } });
const listeners = new Set<() => boolean>();
export const back = { press: () => [...listeners].reverse().some(fn => fn()) };
export const BackHandler = {
  addEventListener(_: string, fn: () => boolean) {
    listeners.add(fn);
    return { remove: () => listeners.delete(fn) };
  },
};

const states = new Set<(state: string) => void>();
export const AppState = {
  currentState: "active",
  change(state: string) { this.currentState = state; for (const send of states) send(state); },
  addEventListener(_: string, send: (state: string) => void) {
    states.add(send);
    return { remove() { states.delete(send); } };
  },
};
