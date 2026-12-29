import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defaultConfig } from "../../packages/cordwain/src/style/config";
import { getWasmCompiler } from "../../packages/cordwain/src/compiler/wasm";
import {
  createTable,
  parseBoxShadow,
  resolveColorString,
  resolveGradientString,
  resolveStyle,
  type NativeEnv,
  type RawTableEntry,
} from "../../packages/cordwain/src/native";

const wasm = getWasmCompiler();
const HEAD = 'import { style } from "cordwain";\n';

function compileNative(body: string, target: "native" | "ios" | "android" | "host" = "native") {
  return wasm.compile({
    file: "Screen.tsx",
    code: `${HEAD}${body}`,
    config: defaultConfig,
    sources: ["cordwain", "cordwain/style"],
    target,
    emitCode: true,
    emitIr: true,
  });
}

function makeEnv(overrides: Partial<NativeEnv> = {}): NativeEnv {
  return {
    platform: "ios",
    theme: "system",
    scheme: "light",
    width: 390,
    height: 844,
    orientation: "portrait",
    fontScale: 1,
    rtl: false,
    reducedMotion: false,
    highContrast: false,
    touch: true,
    config: defaultConfig,
    ...overrides,
  };
}

describe("platform capability matrix JSON generated from compiler", () => {
  test("shipped dist/platform-matrix.json matches live WASM compiler output", () => {
    const distPath = resolve(import.meta.dir, "../../packages/cordwain/dist/platform-matrix.json");
    expect(existsSync(distPath)).toBe(true);
    const shipped = readFileSync(distPath, "utf8").trim();
    const live = wasm.platformMatrixJson().trim();
    expect(shipped).toBe(live);

    const parsed = wasm.platformMatrix();
    expect(parsed.version).toBe(1);
    expect(parsed.targets).toEqual(["web", "native", "ios", "android", "host"]);
    expect(parsed.properties.px?.native).toBe("supported");
    expect(parsed.properties.shadow?.native).toBe("filled");
    expect(parsed.properties.minH?.native).toBe("filled");
    expect(parsed.properties.aspect?.native).toBe("filled");
    expect(parsed.properties.backdropFilter?.native).toBe("unsupported");
    expect(parsed.properties.backdropFilter?.reason).toContain("backdrop-filter");
    expect(parsed.properties.backdropFilter?.workaround).toBeTruthy();
    expect(parsed.conditions.print?.native).toBe("unsupported");
    expect(parsed.pseudoElements["::before"]?.native).toBe("unsupported");
  });
});

describe("unsupported phone features fail the build with file, line, reason and workaround", () => {
  const cases: readonly [string, string, RegExp][] = [
    [`const a = style({ columns: 3 });`, "CW030", /flexbox.*Workaround:/],
    [`const a = style({ backdropFilter: "blur(8px)" });`, "CW030", /backdrop-filter.*Workaround:/],
    [`const a = style({ clipPath: "circle(50%)" });`, "CW030", /clip-path.*Workaround:/],
    [`const a = style({ float: "left" });`, "CW030", /float.*Workaround:/],
    [`const a = style({ visibility: "hidden" });`, "CW030", /visibility.*Workaround:/],
    [`const a = style({ caretColor: "accent" });`, "CW030", /caret-color.*Workaround:/],
    [`const a = style({ animation: "spin 1s linear infinite" });`, "CW030", /keyframes.*Workaround:/],
    [`const a = style({ borderCollapse: "collapse" });`, "CW030", /table.*Workaround:/],
    [`const a = style({ "::before": { content: "x" } });`, "CW031", /::before.*Workaround:/],
    [`const a = style({ "::placeholder": { color: "ink" } });`, "CW031", /placeholderTextColor/],
    [`const a = style({ "--my-var": 12 });`, "CW032", /custom properties.*Workaround:/],
    [`const a = style({ display: "grid" });`, "CW033", /not supported.*Workaround:/],
    [`const a = style({ position: "fixed" });`, "CW033", /fixed.*Workaround:/],
    [`const a = style({ overflow: "auto" });`, "CW033", /ScrollView/],
    [`const a = style({ border: "2px double line" });`, "CW033", /double.*Workaround:/],
    [`const a = style({ backgroundImage: "url(/hero.png)" });`, "CW033", /ImageBackground/],
    [`const a = style({ backgroundImage: "conic-gradient(red, blue)" });`, "CW033", /conic-gradient/],
    [`const a = style({ cursor: "grab" });`, "CW033", /pointer/],
    [`const a = style({ color: "currentColor" });`, "CW033", /currentColor.*Workaround:/],
    [`const a = style({ w: "calc(100% - 16px)" });`, "CW033", /fluid/],
    [`const a = style({ pt: "env(safe-area-inset-top)" });`, "CW033", /useSafeAreaInsets/],
    [`const a = style({ bg: { print: "ink" } });`, "CW034", /print.*Workaround:/],
    [`const a = style({ bg: { forcedColors: "ink" } });`, "CW034", /contrast/],
    [`const a = style({ bg: { "supports(display: grid)": "ink" } });`, "CW034", /platform keys/],
  ];

  for (const [src, code, pattern] of cases) {
    test(`${code}: ${src}`, () => {
      const res = compileNative(src, "native");
      expect(res.problems.length).toBeGreaterThan(0);
      const diag = res.problems[0]!;
      expect(diag.code).toBe(code);
      expect(diag.file).toBe("Screen.tsx");
      expect(diag.line).toBe(2);
      expect(diag.column).toBeGreaterThan(0);
      expect(diag.message).toMatch(pattern);
    });
  }

  test("web-only properties gated under `web` produce zero errors on native and host", () => {
    const src = `const s = style({
      display: { web: "grid", native: "flex" },
      cursor: { web: "grab", native: "pointer" },
      bg: { web: "raised", ios: "overlay", android: "base" },
    });`;
    expect(compileNative(src, "native").problems).toEqual([]);
    expect(compileNative(src, "ios").problems).toEqual([]);
    expect(compileNative(src, "android").problems).toEqual([]);
    // Host rejects CSS cursor even under `native`, and succeeds when gated to `web`:
    expect(compileNative(src, "host").problems[0]?.code).toBe("CW030");
    const hostSrc = `const s = style({
      display: { web: "grid", native: "flex" },
      cursor: { web: "grab" },
      bg: { web: "raised", ios: "overlay", android: "base" },
    });`;
    expect(compileNative(hostSrc, "host").problems).toEqual([]);
  });
});

describe("filled phone gaps match web meaning", () => {
  test("mix() and alpha() resolve identically in compiler and native runtime across schemes", () => {
    const res = compileNative(`const s = style({ bg: "mix(accent, raised, 30%)", color: "alpha(ink, 0.4)" });`);
    expect(res.problems).toEqual([]);
    const tables = createTable(res.nativeTables as Record<string, RawTableEntry>);
    const entry = tables.t0!;

    for (const scheme of ["light", "dark"] as const) {
      const env = makeEnv({ scheme });
      const resolved = resolveStyle(entry, env);
      const ctx = { config: defaultConfig, scheme, theme: "system" };
      expect(resolved?.backgroundColor).toBe(resolveColorString("mix(accent, raised, 30%)", ctx));
      expect(resolved?.color).toBe(resolveColorString("alpha(ink, 0.4)", ctx));
    }
  });

  test("fluid(min, max) interpolates smoothly across viewport widths", () => {
    const res = compileNative(`const s = style({ w: "fluid(100px, 300px)" });`);
    expect(res.problems).toEqual([]);
    const entry = createTable(res.nativeTables as Record<string, RawTableEntry>).t0!;
    expect(resolveStyle(entry, makeEnv({ width: 320 }))?.width).toBe(100);
    expect(resolveStyle(entry, makeEnv({ width: 375 }))?.width).toBe(100);
    expect(resolveStyle(entry, makeEnv({ width: 827.5 }))?.width).toBe(200);
    expect(resolveStyle(entry, makeEnv({ width: 1280 }))?.width).toBe(300);
    expect(resolveStyle(entry, makeEnv({ width: 1600 }))?.width).toBe(300);
  });

  test("shadows compile to RN 0.8x boxShadow arrays (including multi-layer & inset)", () => {
    const res = compileNative(`const s = style({ shadow: "crease" });`);
    expect(res.problems).toEqual([]);
    const entry = createTable(res.nativeTables as Record<string, RawTableEntry>).t0!;
    const light = resolveStyle(entry, makeEnv({ scheme: "light" }))?.boxShadow;
    const dark = resolveStyle(entry, makeEnv({ scheme: "dark" }))?.boxShadow;
    expect(Array.isArray(light)).toBe(true);
    expect((light as { inset?: boolean }[]).length).toBe(3);
    expect((light as { inset?: boolean }[])[0]?.inset).toBe(true);
    expect(light).toEqual(parseBoxShadow("crease", { config: defaultConfig, scheme: "light", theme: "system" }));
    expect(dark).toEqual(parseBoxShadow("crease", { config: defaultConfig, scheme: "dark", theme: "system" }));
  });

  test("linear-gradient and radial-gradient resolve theme tokens per scheme", () => {
    const res = compileNative(`const s = style({ backgroundImage: "linear-gradient(135deg, $accent 0%, $raised 100%)" });`);
    expect(res.problems).toEqual([]);
    const entry = createTable(res.nativeTables as Record<string, RawTableEntry>).t0!;
    const light = resolveStyle(entry, makeEnv({ scheme: "light" }))?.backgroundImage;
    const dark = resolveStyle(entry, makeEnv({ scheme: "dark" }))?.backgroundImage;
    expect(light).toBe(
      resolveGradientString("linear-gradient(135deg, $accent 0%, $raised 100%)", {
        config: defaultConfig,
        scheme: "light",
        theme: "system",
      }),
    );
    expect(dark).not.toBe(light);
  });

  test("aspect, logical properties, RTL textAlign, and minH with text size scaling", () => {
    const res = compileNative(
      `const s = style({ aspect: "16 / 9", ps: 12, pe: 4, r: "8px 16px", textAlign: "start", minH: 44 });`,
    );
    expect(res.problems).toEqual([]);
    const entry = createTable(res.nativeTables as Record<string, RawTableEntry>).t0!;
    const ltr = resolveStyle(entry, makeEnv({ rtl: false, fontScale: 1 }));
    expect(ltr).toMatchObject({
      aspectRatio: 1.7778,
      paddingStart: 12,
      paddingEnd: 4,
      borderTopStartRadius: 8,
      borderTopEndRadius: 16,
      borderBottomEndRadius: 8,
      borderBottomStartRadius: 16,
      textAlign: "left",
      minHeight: 44,
    });
    const rtlLarge = resolveStyle(entry, makeEnv({ rtl: true, fontScale: 1.5 }));
    expect(rtlLarge?.textAlign).toBe("right");
    expect(rtlLarge?.minHeight).toBe(66);
    // Never shrinks below base hit target when fontScale < 1
    const small = resolveStyle(entry, makeEnv({ fontScale: 0.8 }));
    expect(small?.minHeight).toBe(44);
  });

  test("group, peer, hover (iPad/Mac), and focus states evaluate in canonical rank order", () => {
    const res = compileNative(
      `const s = style({
        bg: { default: "raised", groupHover: "control", "peerChecked/agree": "selected", hover: "control-hover", focus: "accent" },
        cursor: "pointer",
      });`,
    );
    expect(res.problems).toEqual([]);
    const entry = createTable(res.nativeTables as Record<string, RawTableEntry>).t0!;
    const baseEnv = makeEnv();
    const colorOf = (tok: string) => resolveColorString(tok, { config: defaultConfig, scheme: "light", theme: "system" });

    expect(resolveStyle(entry, baseEnv)?.backgroundColor).toBe(colorOf("raised"));
    expect(resolveStyle(entry, makeEnv({ groups: { default: { hover: true, focus: false } } }))?.backgroundColor).toBe(colorOf("control"));
    expect(resolveStyle(entry, makeEnv({ peers: { agree: { hover: false, focus: false, checked: true } } }))?.backgroundColor).toBe(colorOf("selected"));
    expect(resolveStyle(entry, baseEnv, undefined, { hovered: true })?.backgroundColor).toBe(colorOf("control-hover"));
    // focus outranks hover
    expect(resolveStyle(entry, baseEnv, undefined, { hovered: true, focused: true })?.backgroundColor).toBe(colorOf("accent"));
    // disabled suppresses hover
    expect(resolveStyle(entry, baseEnv, undefined, { hovered: true, disabled: true })?.backgroundColor).toBe(colorOf("raised"));
  });
});
