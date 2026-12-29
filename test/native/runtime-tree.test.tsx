/**
 * React 19 New Architecture tree renderer tests covering:
 * - Zero hooks & zero re-renders for static styles
 * - Single subscription per component for reactive traits
 * - Render counts on theme changes (0 renders with host driver; minimal exact renders on RN)
 * - Nested `<Theme>` to arbitrary depth
 * - `<Group>`, `<PeerScope>`, `<Container>`, iPad/Mac pointer hover & focus
 * - Motion: springs from (duration, bounce), native driver, mid-flight velocity-preserving interruption,
 *   reduced motion on by default, and `<Presence>` mount/exit/re-entry lifecycle.
 */
import { beforeEach, describe, expect, test } from "bun:test";
import { transformSync } from "esbuild";
import React, { createElement } from "react";
import { defaultConfig, defineConfig } from "../../packages/cordwain/src/style/config";
import { getWasmCompiler } from "../../packages/cordwain/src/compiler/wasm";
import {
  Container,
  DEP_SIZE,
  DEP_THEME,
  Group,
  HostStyleEngine,
  InterruptibleMotionValue,
  PeerScope,
  Presence,
  Theme,
  canUseNativeDriver,
  createFallbackAnimated,
  createTable,
  mergeEntries,
  mergeNative,
  nativeEnvStore,
  parseTransition,
  registerThemes,
  resolveColorString,
  resolveProps,
  resolveStateStyle,
  resolveStyle,
  setHostThemeDriver,
  setTheme,
  springFromDurationBounce,
  updateNativeEnv,
  useEnv,
  useInteractiveState,
  usePresence,
  useTheme,
  type RecordedAnimationCall,
} from "../../packages/cordwain/src/native";
import { Pressable, Text, View, renderRN } from "./rn-test-renderer";

const wasm = getWasmCompiler();

function compileAndLoadComponents<T>(source: string, config = defaultConfig): { readonly mod: T; readonly code: string } {
  const res = wasm.compile({
    file: "App.tsx",
    code: source,
    config,
    sources: ["cordwain"],
    target: "native",
    emitCode: true,
  });
  if (res.problems.length) {
    throw new Error(res.problems.map((p) => `${p.code} ${p.message}`).join("\n"));
  }
  const stripped = res.code!.replace(/^import\s+[^;]+;\s*/gm, "");
  const js = transformSync(stripped, { loader: "tsx", format: "cjs", jsx: "transform", jsxFactory: "React.createElement" }).code;
  const mod = { exports: {} as T };
  new Function(
    "module",
    "exports",
    "React",
    "View",
    "Text",
    "Pressable",
    "Theme",
    "Group",
    "PeerScope",
    "Container",
    "useInteractiveState",
    "__cwTable",
    "__cwSub",
    "__cwStyle",
    "__cwProps",
    "__cwState",
    "__cwMerge",
    "__cwMergeEntries",
    js,
  )(
    mod,
    mod.exports,
    React,
    View,
    Text,
    Pressable,
    Theme,
    Group,
    PeerScope,
    Container,
    useInteractiveState,
    createTable,
    useEnv,
    resolveStyle,
    resolveProps,
    resolveStateStyle,
    mergeNative,
    mergeEntries,
  );
  return { mod: mod.exports, code: res.code! };
}

beforeEach(() => {
  nativeEnvStore.resetForTests();
});

describe("React New Architecture tree rendering, zero hooks for static, and render counting", () => {
  test("static component has 0 hooks, 0 subscriptions, and 0 re-renders on any env/theme change", () => {
    const src = `
import { style } from "cordwain";
export let staticRenders = 0;
export function StaticCard() {
  staticRenders++;
  return <View testID="card" {...style({ px: 12, py: 8, r: "md", w: 200, opacity: 0.9 })} />;
}
`;
    const { mod, code } = compileAndLoadComponents<{ StaticCard: React.FC; staticRenders: number }>(src);
    expect(code).not.toContain("__cwSub");
    expect(code).toContain("style={__cw.t0.s}");

    const tree = renderRN(createElement(mod.StaticCard));
    try {
      const node = tree.findByTestID("card");
      expect(node.type).toBe("View");
      expect(node.props.style).toEqual({
        paddingStart: 12,
        paddingEnd: 12,
        paddingTop: 8,
        paddingBottom: 8,
        borderRadius: 9,
        width: 200,
        opacity: 0.9,
      });
      expect(Object.isFrozen(node.props.style)).toBe(true);
      expect(mod.staticRenders).toBe(1);

      // Mutate every single environment trait: static component must NEVER re-render!
      tree.act(() => {
        setTheme("dark");
        updateNativeEnv({ width: 900, height: 600, fontScale: 2, rtl: true, reducedMotion: true, highContrast: true });
      });
      expect(mod.staticRenders).toBe(1);
    } finally {
      tree.unmount();
    }
  });

  test("theme switch causes 0 renders with host driver and exact minimal renders on standard RN", () => {
    const counts = { static: 0, sizeOnly: 0, themed: 0 };
    const src = `
import { style } from "cordwain";
export function StaticBox({ onRender }: { onRender: () => void }) {
  onRender();
  return <View testID="static" {...style({ w: 80, h: 40, r: 8 })} />;
}
export function SizeBox({ onRender }: { onRender: () => void }) {
  onRender();
  return <View testID="size" {...style({ w: { default: 100, md: 300 } })} />;
}
export function ThemedBox({ onRender }: { onRender: () => void }) {
  onRender();
  return (
    <View testID="themed-wrap" {...style({ bg: "raised", p: 12 })}>
      <Text testID="themed-text" {...style({ color: "ink" })}>Hello</Text>
    </View>
  );
}
`;
    const { mod, code } = compileAndLoadComponents<{
      StaticBox: React.FC<{ onRender: () => void }>;
      SizeBox: React.FC<{ onRender: () => void }>;
      ThemedBox: React.FC<{ onRender: () => void }>;
    }>(src);

    // Verify ThemedBox hoisted ONLY ONE subscription for both View & Text!
    const themedFnBody = code.slice(code.indexOf("export function ThemedBox"));
    expect(themedFnBody.match(/__cwSub\(/g)?.length).toBe(1);

    const App = () =>
      createElement(
        View,
        { testID: "root" },
        createElement(mod.StaticBox, { onRender: () => { counts.static++; } }),
        createElement(mod.SizeBox, { onRender: () => { counts.sizeOnly++; } }),
        createElement(mod.ThemedBox, { onRender: () => { counts.themed++; } }),
      );

    // Part A: Standard RN (no host zero-render driver)
    const tree = renderRN(createElement(App));
    try {
      expect(counts).toEqual({ static: 1, sizeOnly: 1, themed: 1 });
      const lightBg = resolveColorString("raised", { config: defaultConfig, scheme: "light", theme: "light" });
      const darkBg = resolveColorString("raised", { config: defaultConfig, scheme: "dark", theme: "dark" });
      expect((tree.findByTestID("themed-wrap").props.style as Record<string, unknown>).backgroundColor).toBe(lightBg);

      // Switch theme to dark: ONLY ThemedBox renders (+1); StaticBox and SizeBox render 0 times!
      tree.act(() => setTheme("dark"));
      expect(counts).toEqual({ static: 1, sizeOnly: 1, themed: 2 });
      expect((tree.findByTestID("themed-wrap").props.style as Record<string, unknown>).backgroundColor).toBe(darkBg);

      // Change viewport width to md (820): ONLY SizeBox renders (+1); StaticBox and ThemedBox render 0 times!
      tree.act(() => updateNativeEnv({ width: 820, height: 1000 }));
      expect(counts).toEqual({ static: 1, sizeOnly: 2, themed: 2 });
      expect((tree.findByTestID("size").props.style as Record<string, unknown>).width).toBe(300);

      // Part B: With zero-render host theme driver attached (Welt phone host):
      // Switching theme causes ZERO React renders across ALL 3 components!
      const hostEngine = new HostStyleEngine();
      setHostThemeDriver(hostEngine);
      tree.act(() => setTheme("light"));
      expect(counts).toEqual({ static: 1, sizeOnly: 2, themed: 2 });
      expect(hostEngine.nativeUpdateCount).toBe(1);
      expect(hostEngine.getActiveThemeId()).toBe(0);

      tree.act(() => setTheme("dark"));
      expect(counts).toEqual({ static: 1, sizeOnly: 2, themed: 2 });
      expect(hostEngine.nativeUpdateCount).toBe(2);
      expect(hostEngine.getActiveThemeId()).toBe(1);
    } finally {
      setHostThemeDriver(null);
      tree.unmount();
    }
  });

  test("nested <Theme> works to arbitrary depth with scheme and custom token inheritance", () => {
    const cfg = defineConfig({
      themes: {
        plum: { scheme: "dark", color: { raised: "#2A152E", accent: "#E879F9" } },
      },
    });
    registerThemes(cfg.themes, defaultConfig);

    const src = `
import { style } from "cordwain";
export function Swatch({ id }: { id: string }) {
  return <View testID={id} {...style({ bg: "raised", border: "accent" })} />;
}
`;
    const { mod } = compileAndLoadComponents<{ Swatch: React.FC<{ id: string }> }>(src, cfg);
    const ThemeLabel = ({ id }: { id: string }) => {
      const name = useTheme();
      return createElement(Text, { testID: id }, name);
    };

    const tree = renderRN(
      createElement(
        View,
        { testID: "root" },
        createElement(mod.Swatch, { id: "d0" }),
        createElement(
          Theme,
          { name: "dark" },
          createElement(mod.Swatch, { id: "d1" }),
          createElement(
            Theme,
            { name: "plum" },
            createElement(mod.Swatch, { id: "d2" }),
            createElement(ThemeLabel, { id: "label-d2" }),
            createElement(
              Theme,
              { name: "custom", scheme: "dark", tokens: { accent: "#00ffaa" } },
              createElement(mod.Swatch, { id: "d3" }),
              createElement(Theme, { name: "light" }, createElement(mod.Swatch, { id: "d4" })),
            ),
          ),
        ),
      ),
    );

    try {
      const styleOf = (id: string) => tree.findByTestID(id).props.style as Record<string, unknown>;
      expect(styleOf("d0").backgroundColor).toBe(resolveColorString("raised", { config: cfg, scheme: "light", theme: "light" }));
      expect(styleOf("d1").backgroundColor).toBe(resolveColorString("raised", { config: cfg, scheme: "dark", theme: "dark" }));
      expect(styleOf("d2").backgroundColor).toBe("#2a152e");
      expect(styleOf("d2").borderColor).toBe("#e879f9");
      expect(tree.findByTestID("label-d2").children).toEqual(["plum"]);
      expect(styleOf("d3").borderColor).toBe("#00ffaa");
      // Depth 4 overrides back to light scheme while inheriting custom accent token
      expect(styleOf("d4").backgroundColor).toBe(resolveColorString("raised", { config: cfg, scheme: "light", theme: "light" }));
      expect(styleOf("d4").borderColor).toBe("#00ffaa");
    } finally {
      tree.unmount();
    }
  });

  test("Group, PeerScope, Container, and pointer hover/focus update RN tree styles cleanly", () => {
    const src = `
import { style } from "cordwain";
export function GroupChild() {
  return <View testID="gchild" {...style({ bg: { default: "raised", "groupHover/card": "accent" } })} />;
}
export function PeerChild() {
  return <View testID="pchild" {...style({ bg: { default: "raised", peerFocus: "selected" } })} />;
}
export function ContainerChild() {
  return <View testID="cchild" {...style({ w: { default: 100, "@>=400": 380 } })} />;
}
`;
    const { mod } = compileAndLoadComponents<{
      GroupChild: React.FC;
      PeerChild: React.FC;
      ContainerChild: React.FC;
    }>(src);

    const tree = renderRN(
      createElement(
        View,
        { testID: "root" },
        createElement(Group, {
          name: "card",
          children: (h) => createElement(View, { testID: "group-host", ...h }, createElement(mod.GroupChild)),
        }),
        createElement(PeerScope, {
          children: (ctrl) =>
            createElement(
              View,
              { testID: "peer-wrap" },
              createElement(View, { testID: "peer-input", ...ctrl.bindPeer() }),
              createElement(mod.PeerChild),
            ),
        }),
        createElement(Container, {
          children: ({ onLayout }) =>
            createElement(View, { testID: "container-host", onLayout }, createElement(mod.ContainerChild)),
        }),
      ),
    );

    try {
      const colorOf = (tok: string) => resolveColorString(tok, { config: defaultConfig, scheme: "light", theme: "light" });
      expect((tree.findByTestID("gchild").props.style as Record<string, unknown>).backgroundColor).toBe(colorOf("raised"));
      tree.act(() => {
        (tree.findByTestID("group-host").props.onHoverIn as () => void)();
      });
      expect((tree.findByTestID("gchild").props.style as Record<string, unknown>).backgroundColor).toBe(colorOf("accent"));

      expect((tree.findByTestID("pchild").props.style as Record<string, unknown>).backgroundColor).toBe(colorOf("raised"));
      tree.act(() => {
        (tree.findByTestID("peer-input").props.onFocus as () => void)();
      });
      expect((tree.findByTestID("pchild").props.style as Record<string, unknown>).backgroundColor).toBe(colorOf("selected"));

      expect((tree.findByTestID("cchild").props.style as Record<string, unknown>).width).toBe(100);
      tree.act(() => {
        (tree.findByTestID("container-host").props.onLayout as (e: { nativeEvent: { layout: { width: number } } }) => void)({
          nativeEvent: { layout: { width: 460 } },
        });
      });
      expect((tree.findByTestID("cchild").props.style as Record<string, unknown>).width).toBe(380);
    } finally {
      tree.unmount();
    }
  });
});

describe("motion on phones: springs, native driver, velocity-preserving interruption, and Presence", () => {
  test("springFromDurationBounce converts perceptual duration and bounce into exact physics", () => {
    const critical = springFromDurationBounce(0.35, 0);
    expect(critical.mass).toBe(1);
    expect(critical.dampingRatio).toBe(1);
    // zeta = c / (2 * sqrt(k * m)) == 1
    expect(critical.damping / (2 * Math.sqrt(critical.stiffness * critical.mass))).toBeCloseTo(1, 5);

    const bouncy = springFromDurationBounce(0.4, 0.3);
    expect(bouncy.dampingRatio).toBeCloseTo(0.7, 5);
    expect(bouncy.damping / (2 * Math.sqrt(bouncy.stiffness * bouncy.mass))).toBeCloseTo(0.7, 5);

    const overdamped = springFromDurationBounce(0.4, -0.3);
    expect(overdamped.dampingRatio).toBeGreaterThan(1);
  });

  test("parseTransition parses web-identical transition values and native driver selection is safe", () => {
    expect(parseTransition({ transition: "opacity, transform", duration: "spring", ease: "spring" })).toMatchObject({
      kind: "spring",
      durationMs: 420,
      properties: ["opacity", "transform"],
    });
    expect(parseTransition({ duration: 0.3, bounce: 0.25 })).toMatchObject({
      kind: "spring",
      durationMs: 300,
      bounce: 0.25,
    });
    expect(parseTransition("opacity 140ms ease-out")).toMatchObject({
      kind: "timing",
      durationMs: 140,
      properties: ["opacity"],
    });
    expect(canUseNativeDriver("opacity")).toBe(true);
    expect(canUseNativeDriver("translateY")).toBe(true);
    expect(canUseNativeDriver("scale")).toBe(true);
    expect(canUseNativeDriver("width")).toBe(false);
    expect(canUseNativeDriver("backgroundColor")).toBe(false);
  });

  test("mid-flight interruption preserves instantaneous velocity and uses native driver", () => {
    const calls: RecordedAnimationCall[] = [];
    // Non-auto-completing mock Animated so the first animation stays in flight until interrupted!
    const animated = {
      Value: createFallbackAnimated().Value,
      spring(_val: unknown, cfg: RecordedAnimationCall["config"]) {
        calls.push({ kind: "spring", config: cfg });
        return { start() {}, stop() {} };
      },
      timing(_val: unknown, cfg: RecordedAnimationCall["config"]) {
        calls.push({ kind: "timing", config: cfg });
        return { start() {}, stop() {} };
      },
    };

    let nowMs = 1000;
    const mv = new InterruptibleMotionValue(0, { property: "translateY", animated, now: () => nowMs });
    const first = mv.to(100, { transition: { duration: 0.4, bounce: 0.1 } });
    expect(first.useNativeDriver).toBe(true);
    expect(first.velocity).toBe(0);

    // Advance 80ms into the spring motion toward 100, then reverse target back to 0!
    nowMs += 80;
    const mid = mv.sample(nowMs);
    expect(mid.value).toBeGreaterThan(20);
    expect(mid.value).toBeLessThan(95);
    expect(mid.velocity).toBeGreaterThan(200); // moving fast upward toward 100!

    const interrupted = mv.to(0, { transition: { duration: 0.4, bounce: 0.1 } });
    expect(interrupted.useNativeDriver).toBe(true);
    expect(interrupted.velocity).toBeCloseTo(mid.velocity, 3);
    expect(calls.length).toBe(2);
    expect((calls[1]!.config as { velocity: number }).velocity).toBeCloseTo(mid.velocity, 3);
    expect(calls[1]!.config.useNativeDriver).toBe(true);

    // Reduced motion skips spring completely and snaps immediately
    const beforeCalls = calls.length;
    mv.to(50, { reducedMotion: true });
    expect(calls.length).toBe(beforeCalls);
    expect(mv.animated.__getValue?.()).toBe(50);
  });

  test("<Presence> keeps exiting children mounted until exit finishes, supports re-entry, and respects reduced motion", () => {
    let exitedCount = 0;
    let triggerSafeRemove: (() => void) | null = null;
    let observedPresent = false;

    function ModalBody() {
      const { isPresent, safeToRemove } = usePresence();
      observedPresent = isPresent;
      triggerSafeRemove = safeToRemove;
      return createElement(View, { testID: "modal", "data-present": isPresent }, createElement(Text, {}, "Sheet"));
    }

    const tree = renderRN(
      createElement(
        Presence,
        { present: true, exitDuration: 5000, onExitComplete: () => { exitedCount++; } },
        createElement(ModalBody),
      ),
    );

    try {
      expect(tree.findByTestID("modal")).toBeDefined();
      expect(observedPresent).toBe(true);

      // Begin exit: stays mounted while isPresent flips to false!
      tree.update(
        createElement(
          Presence,
          { present: false, exitDuration: 5000, onExitComplete: () => { exitedCount++; } },
          createElement(ModalBody),
        ),
      );
      expect(tree.findByTestID("modal")).toBeDefined();
      expect(observedPresent).toBe(false);
      expect(exitedCount).toBe(0);

      // Re-enter mid-exit: stays mounted and flips back to present!
      tree.update(
        createElement(
          Presence,
          { present: true, exitDuration: 5000, onExitComplete: () => { exitedCount++; } },
          createElement(ModalBody),
        ),
      );
      expect(observedPresent).toBe(true);
      expect(exitedCount).toBe(0);

      // Exit again and finish exit animation via safeToRemove()
      tree.update(
        createElement(
          Presence,
          { present: false, exitDuration: 5000, onExitComplete: () => { exitedCount++; } },
          createElement(ModalBody),
        ),
      );
      tree.act(() => triggerSafeRemove?.());
      expect(tree.toJSON()).toBeNull();
      expect(exitedCount).toBe(1);

      // With reduced motion enabled, exit unmounts immediately!
      tree.act(() => updateNativeEnv({ reducedMotion: true }));
      tree.update(
        createElement(
          Presence,
          { present: true, exitDuration: 5000, onExitComplete: () => { exitedCount++; } },
          createElement(ModalBody),
        ),
      );
      expect(tree.findByTestID("modal")).toBeDefined();
      tree.update(
        createElement(
          Presence,
          { present: false, exitDuration: 5000, onExitComplete: () => { exitedCount++; } },
          createElement(ModalBody),
        ),
      );
      expect(tree.toJSON()).toBeNull();
      expect(exitedCount).toBe(2);
    } finally {
      tree.unmount();
    }
  });
});

// Keep imports referenced cleanly
const _checkDeps = [DEP_SIZE, DEP_THEME];
void _checkDeps;
