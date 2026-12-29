/** The ground of the phone kit: text, layout, pressing, icons, portals, safe areas, themes. */
import "./kit-setup";
import { describe, expect, test } from "bun:test";
import { defaultConfig } from "../../packages/cordwain/src/style/config";
import { resolveColorString, updateNativeEnv } from "../../packages/cordwain/src/native";
import { all, byType, call, h, layout, log, nameOf, one, press, render, setup, styleOf, textOf } from "./kit-utils";

const kit = await import("../../packages/cordwain/src/kit-native");
const { Box, Grid, Heading, Icon, CheckIcon, EndIcon, Portal, PortalHost, Pressable, Row, SafeArea, ScrollArea, Separator, Spacer, Stack, Text, VisuallyHidden, setTheme, Theme, registerThemes, style, carryThroughPortals } = kit;

setup();

const color = (token: string, scheme: "light" | "dark" = "light") => resolveColorString(token, { config: defaultConfig, scheme, theme: scheme });

describe("Box, Stack, Row, Grid, Spacer", () => {
  test("Box draws a view with the styles given and nothing the compiler added", () => {
    const tree = render(h(Box, { testID: "box", style: { width: 10 }, __cw: {}, __slots: [], __motion: {} }));
    const box = tree.findByTestID("box");
    expect(box.type).toBe("View");
    expect(styleOf(box)).toEqual({ width: 10 });
    expect(Object.keys(box.props).filter((k) => k.startsWith("__"))).toEqual([]);
  });

  test("Stack and Row lay out with the same space between, and the styles given win", () => {
    const tree = render(h(Stack, { testID: "s", gap: 8, style: { paddingTop: 3 } }, h(Row, { testID: "r", justify: "between", wrap: true })));
    expect(styleOf(tree.findByTestID("s"))).toMatchObject({ flexDirection: "column", gap: 8, alignItems: "stretch", paddingTop: 3 });
    expect(styleOf(tree.findByTestID("r"))).toMatchObject({ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 });
  });

  test("Spacer takes a size or all the room", () => {
    const tree = render(h(Box, { testID: "b" }, h(Spacer, {}), h(Spacer, { size: 6 })));
    const [rest, six] = byType(tree, "View").slice(1);
    expect(styleOf(rest!)).toEqual({ flexGrow: 1 });
    expect(styleOf(six!)).toEqual({ width: 6, height: 6 });
  });

  test("Grid makes as many columns as fit once its width is known, and takes a fixed number", () => {
    const tree = render(h(Grid, { testID: "g", min: 100, gap: 10 }, h(Box, {}), h(Box, {}), h(Box, {})));
    const cells = () => tree.findByTestID("g").children.map((c) => styleOf(c as never).width);
    expect(cells()).toEqual(["100%", "100%", "100%"]);
    layout(tree, tree.findByTestID("g"), 340);
    expect(cells()).toEqual([106.66, 106.66, 106.66]);
    layout(tree, tree.findByTestID("g"), 90);
    expect(cells()).toEqual([90, 90, 90]);
    tree.update(h(Grid, { testID: "g", columns: 2, gap: 10 }, h(Box, {}), h(Box, {})));
    expect(cells()).toEqual([40, 40]);
  });
});

describe("Text and Heading", () => {
  test("every preset is a text style of the theme in the sizes of a finger", () => {
    for (const preset of ["caption", "label", "body", "strong", "reading", "title", "headline", "figure", "input"] as const) {
      const tree = render(h(Text, { testID: "t", text: preset }, "Cut"));
      expect(styleOf(tree.findByTestID("t")).fontSize).toBeGreaterThanOrEqual(13);
    }
    const body = render(h(Text, { testID: "t" }, "Body"));
    expect(styleOf(body.findByTestID("t"))).toMatchObject({ fontSize: 16, lineHeight: 22, color: color("ink"), textAlign: "left" });
  });

  test("lines shortens, tone colours, and text inside text takes over what is around", () => {
    const tree = render(h(Text, { testID: "outer", lines: 2, tone: "danger", text: "title" }, "One ", h(Text, { testID: "inner" }, "two"), h(Text, { testID: "loud", tone: "accent" }, "three")));
    const outer = tree.findByTestID("outer");
    expect(outer.props.numberOfLines).toBe(2);
    expect(outer.props.ellipsizeMode).toBe("tail");
    expect(styleOf(outer)).toMatchObject({ color: color("danger"), fontSize: 20, fontFamily: "Optima" });
    expect(styleOf(tree.findByTestID("inner"))).toEqual({});
    expect(styleOf(tree.findByTestID("loud"))).toEqual({ color: color("accent-ink") });
    expect(textOf(outer)).toBe("One twothree");
  });

  test("dark, right to left and 200 % text", () => {
    const tree = render(h(Text, { testID: "t" }, "a"));
    tree.act(() => void updateNativeEnv({ scheme: "dark", rtl: true, fontScale: 2 }));
    const style = styleOf(tree.findByTestID("t"));
    expect(style.color).toBe(color("ink", "dark"));
    expect(style.textAlign).toBe("right");
    // React Native scales the text itself, so the size in the style stays.
    expect(style.fontSize).toBe(16);
  });

  test("Heading says its level and looks it", () => {
    const tree = render(h(Box, {}, h(Heading, { level: 1 }, "One"), h(Heading, { level: 3 }, "Three"), h(Heading, {}, "Two")));
    expect(all(tree, "heading").map((n) => styleOf(n).fontSize)).toEqual([34, 16, 20]);
    expect(all(tree, "heading")[0]!.props.accessibilityRole).toBe("header");
  });
});

describe("Separator, ScrollArea, VisuallyHidden", () => {
  test("a plain, an upright and a worded line", () => {
    const tree = render(h(Box, {}, h(Separator, { testID: "a" }), h(Separator, { testID: "b", upright: true }), h(Separator, { testID: "c" }, "or")));
    expect(styleOf(tree.findByTestID("a"))).toMatchObject({ height: 1, alignSelf: "stretch" });
    expect(tree.findByTestID("a").props.role).toBe("separator");
    expect(styleOf(tree.findByTestID("b"))).toMatchObject({ width: 1, minHeight: 16 });
    expect(textOf(tree.findByTestID("c"))).toBe("or");
  });

  test("ScrollArea marks the edges with more behind them, names its region and passes scrolling on", () => {
    let heard = 0;
    const tree = render(h(ScrollArea, { label: "Orders", onScroll: () => void heard++ }, h(Text, {}, "rows")));
    expect(one(tree, "region").props["aria-label"]).toBe("Orders");
    const scroll = byType(tree, "ScrollView")[0]!;
    const lines = () => byType(tree, "View").filter((v) => styleOf(v).height === 1).length;
    expect(lines()).toBe(0);
    tree.act(() => void call(scroll, "onScroll", { nativeEvent: { contentOffset: { x: 0, y: 50 }, contentSize: { width: 100, height: 500 }, layoutMeasurement: { width: 100, height: 100 } } }));
    expect(lines()).toBe(2);
    expect(heard).toBe(1);
  });

  test("VisuallyHidden stays for a screen reader", () => {
    const tree = render(h(VisuallyHidden, {}, "Total"));
    const text = byType(tree, "Text")[0]!;
    expect(textOf(text)).toBe("Total");
    expect(styleOf(text)).toMatchObject({ position: "absolute", width: 1 });
    expect(styleOf(text).opacity).toBeUndefined();
  });
});

describe("Pressable", () => {
  test("fires once, tells press, focus and hover, and does nothing when disabled", () => {
    let clicks = 0;
    const states: string[] = [];
    const show = (disabled: boolean) =>
      h(Pressable, { testID: "p", disabled, onClick: () => void clicks++, style: (s: { pressed: boolean; hovered: boolean; focused: boolean }) => (states.push(`${+s.pressed}${+s.hovered}${+s.focused}`), {}) }, h(Text, {}, "Go"));
    const tree = render(show(false));
    const node = () => tree.findByTestID("p");
    press(tree, node());
    expect(clicks).toBe(1);
    styleOf(node(), true);
    expect(states.at(-1)).toBe("100");
    tree.act(() => void call(node(), "onFocus"));
    tree.act(() => void call(node(), "onHoverIn"));
    styleOf(node());
    expect(states.at(-1)).toBe("011");
    tree.update(show(true));
    press(tree, node());
    expect(clicks).toBe(1);
    expect(node().props.disabled).toBe(true);
    expect(node().props["aria-disabled"]).toBe(true);
    styleOf(node(), true);
    expect(states.at(-1)!.slice(0, 2)).toBe("00");
  });

  test("onClick can call off, as a click on the web can", () => {
    let seen: boolean | undefined;
    const tree = render(h(Pressable, { testID: "p", onClick: (e: { preventDefault(): void; defaultPrevented: boolean }) => (e.preventDefault(), (seen = e.defaultPrevented)) }));
    press(tree, tree.findByTestID("p"));
    expect(seen).toBe(true);
  });
});

describe("Icon", () => {
  test("draws a path with thin views in the ink around it, named or hidden", () => {
    const tree = render(h(Box, {}, h(CheckIcon, { testID: "a" }), h(Icon, { testID: "b", path: "M8 3a5 5 0 1 1 0 10", label: "Running", size: 32, color: "#123456" })));
    const a = tree.findByTestID("a");
    expect(a.props["aria-hidden"]).toBe(true);
    expect(a.children.length).toBe(2);
    expect(styleOf(a.children[0] as never).backgroundColor).toBe(color("ink"));
    const b = tree.findByTestID("b");
    expect(b.props.role).toBe("img");
    expect(nameOf(b)).toBe("Running");
    expect(styleOf(b)).toMatchObject({ width: 32, height: 32 });
    expect(b.children.length).toBeGreaterThanOrEqual(8);
  });

  test("turns round with the direction of the text when it has a direction", () => {
    updateNativeEnv({ rtl: true });
    const tree = render(h(Box, {}, h(EndIcon, { testID: "end" }), h(CheckIcon, { testID: "check" })));
    expect(styleOf(tree.findByTestID("end")).transform).toEqual([{ scaleX: -1 }]);
    expect(styleOf(tree.findByTestID("check")).transform).toBeUndefined();
  });

  test("every icon of the web kit is here and can be drawn", async () => {
    const web = await Bun.file(new URL("../../packages/cordwain/src/components/icons.tsx", import.meta.url)).text();
    const names = [...web.matchAll(/export const (\w+Icon) =/g)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(30);
    for (const name of names) {
      const Drawn = (kit as unknown as Record<string, (p: object) => never>)[name];
      expect(Drawn).toBeDefined();
      const tree = render(h(Drawn!, { testID: name }));
      expect(tree.findByTestID(name).children.length).toBeGreaterThan(0);
    }
  });

  test("a path that cannot be read stops with a code and says why", () => {
    const { pieces } = require("../../packages/cordwain/src/kit-native/path");
    for (const bad of ["M", "X 1 2", "1 2", "M0 0 L1", `M0 0${"L1 1".repeat(400)}`, "x".repeat(3000)]) expect(() => pieces(bad)).toThrow(/CWK002/);
    expect(pieces("M0 0h.1")).toHaveLength(1);
    expect(pieces("M1 1a2 2 0 012 2")).not.toHaveLength(0);
  });
});

describe("Portal", () => {
  const Body = ({ id, children }: { id: string; children?: unknown }) => h(Box, { testID: id }, children as never);
  const order = (tree: ReturnType<typeof render>) => tree.findAll((n) => /^layer/.test(String(n.props.testID))).map((n) => n.props.testID);

  test("what is opened later is above, and what is opened from inside is above its parent", () => {
    const show = (first: boolean, second: boolean, nested: boolean) =>
      h(PortalHost, {},
        h(Text, {}, "app"),
        first ? h(Portal, { key: "1" }, h(Body, { id: "layer-first" }, nested ? h(Portal, {}, h(Body, { id: "layer-nested" })) : null)) : null,
        second ? h(Portal, { key: "2" }, h(Body, { id: "layer-second" })) : null);
    const tree = render(show(false, false, false));
    tree.update(show(false, true, false));
    tree.update(show(true, true, false));
    expect(order(tree)).toEqual(["layer-second", "layer-first"]);
    tree.update(show(true, true, true));
    expect(order(tree)).toEqual(["layer-second", "layer-first", "layer-nested"]);
    tree.update(show(false, true, false));
    expect(order(tree)).toEqual(["layer-second"]);
  });

  test("two that open at once, one in the other, still stand in the right order", () => {
    const tree = render(h(PortalHost, {}, h(Portal, {}, h(Body, { id: "layer-outer" }, h(Portal, {}, h(Body, { id: "layer-inner" }))))));
    expect(order(tree)).toEqual(["layer-outer", "layer-inner"]);
  });

  test("a modal one hides what is under it from a screen reader", () => {
    const tree = render(h(PortalHost, {}, h(Box, { testID: "app" }), h(Portal, { modal: true }, h(Body, { id: "layer-modal" }))));
    const hidden = tree.findAll((n) => n.props.importantForAccessibility === "no-hide-descendants");
    expect(hidden).toHaveLength(1);
    expect(tree.findAll((n) => n.props.accessibilityViewIsModal === true)).toHaveLength(1);
  });

  test("themes and carried contexts reach into it", () => {
    const { createContext, useContext } = require("react");
    const Name = carryThroughPortals(createContext("none"));
    const Says = () => h(Text, { testID: "says" }, useContext(Name));
    const tree = render(h(PortalHost, {}, h(Theme, { name: "dark" }, h(Name.Provider, { value: "here" }, h(Portal, {}, h(Says, {}))))));
    expect(textOf(tree.findByTestID("says"))).toBe("here");
    expect(styleOf(tree.findByTestID("says")).color).toBe(color("ink", "dark"));
  });

  test("without a host it says what to do", () => {
    const quiet = console.error;
    console.error = () => {};
    try {
      expect(() => render(h(Portal, {}, h(Text, {}, "x")))).toThrow(/CWK001.*PortalHost/s);
    } finally {
      console.error = quiet;
    }
  });
});

describe("SafeArea", () => {
  test("measures React Native's own and keeps clear of the edges asked for", () => {
    const tree = render(h(SafeArea, { testID: "safe", edges: ["top", "bottom"] }, h(Text, {}, "x")));
    const measurer = byType(tree, "SafeAreaView")[0]!;
    layout(tree, measurer, 390, 844);
    layout(tree, measurer.children[0] as never, 390, 844 - 47 - 34, 0, 47);
    expect(styleOf(tree.findByTestID("safe"))).toMatchObject({ paddingTop: 47, paddingBottom: 34, paddingLeft: 0, paddingRight: 0 });
  });
});

describe("themes and the environment", () => {
  test("a theme of the app recolours the kit, though the kit was compiled without it", () => {
    registerThemes({ plum: { scheme: "dark", color: { ink: "#abcdef" } } });
    const tree = render(h(Text, { testID: "t" }, "x"));
    tree.act(() => setTheme("plum"));
    expect(styleOf(tree.findByTestID("t"))).toMatchObject({ color: "#abcdef", fontSize: 16 });
    tree.act(() => setTheme("system", { scheme: "light" }));
    expect(styleOf(tree.findByTestID("t")).color).toBe(color("ink"));
  });

  test("tokens given to a Theme are used, and text is not scaled twice", () => {
    updateNativeEnv({ fontScale: 2 });
    const tree = render(h(Theme, { name: "light", tokens: { ink: "#010203" } }, h(Text, { testID: "t" }, "x")));
    expect(styleOf(tree.findByTestID("t"))).toMatchObject({ color: "#010203", fontSize: 16, lineHeight: 22 });
  });

  test("style is exported, so that the import a compiled file keeps is there", () => {
    expect(typeof style).toBe("function");
    expect(log.announced).toEqual([]);
  });
});
