import "./kit-setup";
import { mock, test, expect, afterEach } from "bun:test";
import { makeHostComponent } from "./rn-test-renderer";
import { h, log, render, setup, styleOf } from "./kit-utils";
import { Keyboard, View } from "./rn-mock";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { createFallbackAnimated, getAnimated, getMotionDriver, registerAnimated, registerMotionDriver, type AnimatedValueLike, type RecordedAnimationCall } from "../../packages/cordwain/src/native/motion";
import { registerReanimated } from "../../packages/cordwain/src/native/reanimated";

const hosts = ["View", "Text", "Pressable", "TextField", "TextArea", "Scroll", "Image", "Switch", "ProgressView"];
mock.module("welt/native", () => ({
  ...Object.fromEntries(hosts.map(name => [name, makeHostComponent(name, "welt-" + name.toLowerCase())])),
  getNativeEnvironment: () => ({ isRTL: false }),
  useNativeEnvironment: () => ({ isRTL: false }),
}));
const welt = await import("../../packages/cordwain/src/kit-native/platform-welt");
const { Moving } = await import("../../packages/cordwain/src/kit-native/motion");
const { Loop, useDrag, useKeyboardHeight } = await import("../../packages/cordwain/src/kit-native/platform");
const original = getAnimated();
setup();
afterEach(() => {
  registerAnimated(original);
  registerMotionDriver(null);
});

for (const [component, host, props] of [
  ["View", "View", {}], ["Text", "Text", {}], ["Pressable", "Pressable", {}],
  ["TextInput", "TextField", { multiline: false }], ["TextInput", "TextArea", { multiline: true }],
  ["ScrollView", "Scroll", {}], ["Image", "Image", { source: { uri: "image" } }],
  ["Switch", "Switch", { value: true }], ["ActivityIndicator", "ProgressView", {}],
  ["Modal", "View", {}], ["SafeAreaView", "View", {}], ["Loop", "View", { kind: "spin" }],
  ["HostMoving", "View", { to: { x: 4 } }],
] as const) {
  test(`Welt maps ${component} to ${host}`, () => {
    const tree = render(h(welt[component]!, { testID: "host", ...props }));
    expect(tree.findByTestID("host").type).toBe(host);
  });
}

const move = (width: number, instant = false) => h(Moving, { testID: "move", to: { width }, instant });

test("without Reanimated the kit uses Animated.View", () => {
  expect(registerReanimated(null)).toBe(false);
  expect(getMotionDriver()).toBeNull();
  expect(render(move(10)).findByTestID("move").type).toBe("Animated.View");
});

test("Reanimated drives width when registered", () => {
  const targets: number[] = [];
  expect(registerReanimated({
    default: { View: makeHostComponent("Reanimated.View", "reanimated-view") },
    useSharedValue: value => ({ value }),
    useAnimatedStyle: make => make(),
    withSpring(to) { targets.push(to); return to; },
  })).toBe(true);
  const tree = render(move(10));
  tree.update(move(42));
  expect(tree.findByTestID("move").type).toBe("Reanimated.View");
  expect(targets.at(-1)).toBe(42);
});

for (const mode of ["spring", "instant", "reduced"]) {
  test(`Moving reaches its target with ${mode}`, () => {
    const calls: RecordedAnimationCall[] = [];
    registerAnimated(createFallbackAnimated(calls));
    updateNativeEnv({ reducedMotion: mode === "reduced" });
    const tree = render(move(10, true));
    tree.update(move(42, mode === "instant"));
    const width = styleOf(tree.findByTestID("move")).width as AnimatedValueLike;
    expect(width.__getValue?.()).toBe(42);
    expect(calls.map(c => c.kind)).toEqual(mode === "spring" ? ["spring"] : []);
  });
}

test("unmount stops a spring still in flight", () => {
  const events: string[] = [];
  registerAnimated({
    ...createFallbackAnimated(),
    spring: () => ({ start() { events.push("start"); }, stop() { events.push("stop"); } }),
  });
  const tree = render(move(10, true));
  tree.update(move(42));
  expect(events).toEqual(["start"]);
  tree.unmount();
  expect(events).toEqual(["start", "stop"]);
});

test("drag reports origin, displacement and release velocity in order", () => {
  const events: unknown[] = [];
  function Drag() {
    const handlers = useDrag({
      axis: "x", enabled: true,
      onStart: p => events.push(["start", p]),
      onMove: p => events.push(["move", p]),
      onEnd: p => events.push(["end", p]),
    });
    return h(View, { testID: "drag", ...handlers });
  }
  const node = render(h(Drag)).findByTestID("drag");
  const handlers = node.props.responder as Record<string, (event: object, gesture: object) => void>;
  const event = { nativeEvent: { locationX: 3, locationY: 7 } };
  handlers.onPanResponderGrant!(event, {});
  handlers.onPanResponderMove!(event, { dx: 9, dy: -2 });
  handlers.onPanResponderRelease!(event, { dx: 14, dy: -3, vx: 2, vy: -1 });
  expect(events).toEqual([
    ["start", { x: 3, y: 7 }], ["move", { dx: 9, dy: -2 }],
    ["end", { dx: 14, dy: -3, vx: 2, vy: -1, cancelled: false }],
  ]);
});

test("unmount stops a loop", () => {
  const tree = render(h(Loop, { kind: "spin" }));
  expect(log.loops).toBe(1);
  tree.unmount();
  expect(log.loops).toBe(0);
});

test("keyboard height follows show and hide until unmount", () => {
  function Probe() {
    return h(View, { testID: "probe", height: useKeyboardHeight() });
  }
  const tree = render(h(Probe));
  const height = () => tree.findByTestID("probe").props.height;
  expect(height()).toBe(0);
  tree.act(() => Keyboard.listeners.get("keyboardWillShow")!({ endCoordinates: { height: 336 } }));
  expect(height()).toBe(336);
  tree.act(() => Keyboard.listeners.get("keyboardWillHide")!({ endCoordinates: { height: 336 } }));
  expect(height()).toBe(0);
  tree.unmount();
  expect(Keyboard.listeners.size).toBe(0);
});
