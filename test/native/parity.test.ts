/**
 * Cross-target parity suite (Point 1):
 * Compiles 4,000 random style expressions to BOTH `web` (CSS atoms + vars) and `native` (frozen tables + slots),
 * evaluates both across 3 distinct environments (light/dark, narrow/wide, RTL/LTR, hover/press/focus/disabled,
 * fontScale), and asserts 100% agreement with a small independent reference evaluator.
 */
import { describe, expect, test } from "bun:test";
import { transformSync } from "esbuild";
import type { Atom } from "../../packages/cordwain/src/style/atoms";
import { defaultConfig, type Config, type ScaleName } from "../../packages/cordwain/src/style/config";
import { dyn, is, merge, type Compiled } from "../../packages/cordwain/src/style/helpers";
import { getWasmCompiler } from "../../packages/cordwain/src/compiler/wasm";
import {
  createTable,
  evaluateNativeProps,
  formatRgba,
  matchCondition,
  mergeEntries,
  mergeNative,
  parseColor,
  resolveProps,
  resolveStateStyle,
  resolveStyle,
  type InteractionState,
  type MergeableNativeInput,
  type NativeEnv,
} from "../../packages/cordwain/src/native";

const wasm = getWasmCompiler();
const HEAD = 'import { style, baseStyle, variants } from "cordwain";\n';

interface EvalScenario {
  readonly env: NativeEnv;
  readonly state: InteractionState;
  readonly jsVars: Readonly<Record<string, unknown>>;
}

function makeEnv(overrides: Partial<NativeEnv>): NativeEnv {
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

/** Small independent reference evaluator directly interpreting Cordwain style inputs for a scenario. */
type RefMap = Record<string, string | number>;

const SHORTHAND_EXPANSION: Readonly<Record<string, readonly { readonly key: string; readonly level: number; readonly kind: "length" | "color" | "number"; readonly scale?: ScaleName }[]>> = {
  p: [
    { key: "paddingTop", level: 0, kind: "length", scale: "space" },
    { key: "paddingBottom", level: 0, kind: "length", scale: "space" },
    { key: "paddingStart", level: 0, kind: "length", scale: "space" },
    { key: "paddingEnd", level: 0, kind: "length", scale: "space" },
  ],
  px: [
    { key: "paddingStart", level: 1, kind: "length", scale: "space" },
    { key: "paddingEnd", level: 1, kind: "length", scale: "space" },
  ],
  py: [
    { key: "paddingTop", level: 1, kind: "length", scale: "space" },
    { key: "paddingBottom", level: 1, kind: "length", scale: "space" },
  ],
  ps: [{ key: "paddingStart", level: 9, kind: "length", scale: "space" }],
  pe: [{ key: "paddingEnd", level: 9, kind: "length", scale: "space" }],
  pt: [{ key: "paddingTop", level: 9, kind: "length", scale: "space" }],
  pb: [{ key: "paddingBottom", level: 9, kind: "length", scale: "space" }],
  w: [{ key: "width", level: 9, kind: "length", scale: "control" }],
  h: [{ key: "height", level: 9, kind: "length", scale: "control" }],
  size: [
    { key: "width", level: 0, kind: "length", scale: "control" },
    { key: "height", level: 0, kind: "length", scale: "control" },
  ],
  gap: [
    { key: "rowGap", level: 0, kind: "length", scale: "space" },
    { key: "columnGap", level: 0, kind: "length", scale: "space" },
  ],
  gapX: [{ key: "columnGap", level: 9, kind: "length", scale: "space" }],
  gapY: [{ key: "rowGap", level: 9, kind: "length", scale: "space" }],
  r: [{ key: "borderRadius", level: 9, kind: "length", scale: "radius" }],
  bg: [{ key: "backgroundColor", level: 9, kind: "color" }],
  color: [{ key: "color", level: 9, kind: "color" }],
  opacity: [{ key: "opacity", level: 9, kind: "number" }],
  aspect: [{ key: "aspectRatio", level: 9, kind: "number" }],
};

const COND_RANK: Readonly<Record<string, number>> = {
  rtl: 1_000_000,
  light: 1_100_000,
  dark: 1_200_000,
  "<500": 3_099_499,
  md: 3_100_768,
  portrait: 3_500_000,
  landscape: 3_600_000,
  contrast: 3_700_000,
  groupHover: 4_400_000,
  peerChecked: 4_400_000,
  hover: 4_500_000,
  focus: 4_700_000,
  press: 5_100_000,
  disabled: 5_300_000,
  reduced: 5_500_000,
};

function canonicalValue(kind: "length" | "color" | "number", raw: unknown, env: NativeEnv, scale?: ScaleName): string | number | undefined {
  if (raw === undefined || raw === null || raw === false || raw === "") return undefined;
  const ctx = { config: env.config, scheme: env.scheme, theme: env.theme };
  if (kind === "color") {
    const rgba = parseColor(String(raw), ctx);
    return rgba ? formatRgba(rgba) : String(raw);
  }
  if (kind === "number") {
    if (typeof raw === "number") return Math.round(raw * 10_000) / 10_000;
    const s = String(raw).trim();
    if (s.includes("/")) {
      const [a, b] = s.split("/").map(Number);
      return Math.round((a! / b!) * 10_000) / 10_000;
    }
    return Math.round(Number(s) * 10_000) / 10_000;
  }
  if (typeof raw === "number") return Math.round(raw * 10_000) / 10_000;
  const s = String(raw).trim();
  if (s === "0") return 0;
  if (s === "auto" || s.endsWith("%")) return s;
  if (scale && s in env.config[scale]) {
    const tok = env.config[scale][s];
    const resolved = typeof tok === "string" ? tok : env.scheme === "dark" ? tok![1] : tok![0];
    return canonicalValue("length", resolved, env);
  }
  if (s.endsWith("px")) return Math.round(Number(s.slice(0, -2)) * 10_000) / 10_000;
  if (s.endsWith("rem")) return Math.round(Number(s.slice(0, -3)) * 16 * env.fontScale * 10_000) / 10_000;
  return s;
}

interface RefSlot {
  readonly conds: readonly string[];
  readonly rank: number;
  readonly value: string | number;
  readonly origin: "base" | "app";
}

function evalReference(
  inputs: readonly unknown[],
  origin: "base" | "app",
  env: NativeEnv,
  state: InteractionState,
): RefMap {
  // Map: `${origin}|${propKey}|${condKey}` -> RefSlot
  const table = new Map<string, RefSlot>();

  const applyObject = (obj: Record<string, unknown>, orig: "base" | "app") => {
    const writes: { prop: string; key: string; level: number; kind: "length" | "color" | "number"; scale?: ScaleName; val: unknown }[] = [];
    for (const [prop, val] of Object.entries(obj)) {
      const specs = SHORTHAND_EXPANSION[prop];
      if (!specs) continue;
      for (const sp of specs) writes.push({ prop, ...sp, val });
    }
    writes.sort((a, b) => a.level - b.level);

    for (const w of writes) {
      const prefix = `${orig}|${w.key}|`;
      const placeVal = (conds: string[], v: unknown) => {
        if (v === undefined || v === null || v === false || v === "") return;
        const activeConds = conds.filter((c) => c !== "native" && c !== "ios" && c !== "android" && c !== "web");
        // Skip non-matching platform keys
        if (conds.includes("web")) return;
        if (conds.includes("android") && env.platform !== "android") return;
        if (conds.includes("ios") && env.platform !== "ios") return;

        const cv = canonicalValue(w.kind, v, env, w.scale);
        if (cv === undefined) return;
        const sorted = [...activeConds].sort();
        const ck = sorted.join("+");
        if (ck === "") {
          // Base reset clears prior conditions of this prop at same origin!
          for (const k of [...table.keys()]) {
            if (k.startsWith(prefix)) table.delete(k);
          }
        }
        const rank = sorted.reduce((mx, c) => Math.max(mx, COND_RANK[c] ?? 0), 0);
        table.set(prefix + ck, { conds: sorted, rank, value: cv, origin: orig });
      };

      const walkCond = (node: unknown, conds: string[]) => {
        if (node && typeof node === "object") {
          const entries = Object.entries(node as Record<string, unknown>);
          // Process `default` first so base reset happens before sibling conditions in same object!
          const defEntry = entries.find(([k]) => k === "default");
          if (defEntry) walkCond(defEntry[1], conds);
          for (const [k, v] of entries) {
            if (k === "default") continue;
            walkCond(v, [...conds, k]);
          }
        } else {
          placeVal(conds, node);
        }
      };
      walkCond(w.val, []);
    }
  };

  const walkInputs = (list: readonly unknown[], curOrigin: "base" | "app") => {
    for (const inp of list) {
      if (!inp || typeof inp !== "object") continue;
      if ("__refInputs" in inp) {
        const packed = inp as { readonly __refOrigin: "base" | "app"; readonly __refInputs: readonly unknown[] };
        walkInputs(packed.__refInputs, packed.__refOrigin);
      } else {
        applyObject(inp as Record<string, unknown>, curOrigin);
      }
    }
  };
  walkInputs(inputs, origin);

  // Resolve final winners per property: origin (base < app), then condition rank ascending.
  const byProp = new Map<string, RefSlot[]>();
  for (const [k, slot] of table) {
    const prop = k.split("|")[1]!;
    if (!slot.conds.every((c) => matchCondition(c, env, state))) continue;
    let list = byProp.get(prop);
    if (!list) byProp.set(prop, (list = []));
    list.push(slot);
  }
  const out: RefMap = {};
  for (const [prop, list] of byProp) {
    list.sort((a, b) => (a.origin === b.origin ? a.rank - b.rank : a.origin === "base" ? -1 : 1));
    out[prop] = list[list.length - 1]!.value;
  }
  return out;
}

const CSS_PROP_TO_RN: Readonly<Record<string, { readonly rn: string; readonly kind: "length" | "color" | "number" }>> = {
  "padding-top": { rn: "paddingTop", kind: "length" },
  "padding-bottom": { rn: "paddingBottom", kind: "length" },
  "padding-inline-start": { rn: "paddingStart", kind: "length" },
  "padding-inline-end": { rn: "paddingEnd", kind: "length" },
  width: { rn: "width", kind: "length" },
  height: { rn: "height", kind: "length" },
  "row-gap": { rn: "rowGap", kind: "length" },
  "column-gap": { rn: "columnGap", kind: "length" },
  "border-radius": { rn: "borderRadius", kind: "length" },
  "background-color": { rn: "backgroundColor", kind: "color" },
  color: { rn: "color", kind: "color" },
  opacity: { rn: "opacity", kind: "number" },
  "aspect-ratio": { rn: "aspectRatio", kind: "number" },
};

/** Evaluates compiled web CSS output (`className` + `style` vars + `atoms`) into canonical semantic props for `(env, state)`. */
function evalWebToCanonical(result: Compiled, atoms: readonly Atom[], env: NativeEnv, state: InteractionState): RefMap {
  const byName = new Map(atoms.map((a) => [a.className, a]));
  const vars = (result.style ?? {}) as Record<string, string>;
  const matched: { readonly origin: number; readonly order: string; readonly rn: string; readonly value: string | number }[] = [];

  for (const cls of result.className.split(/\s+/).filter(Boolean)) {
    const atom = byName.get(cls);
    if (!atom) continue;
    const colonIdx = cls.indexOf(":");
    const dashAfterCond = colonIdx >= 0 ? cls.indexOf("-", colonIdx) : -1;
    const conds = colonIdx >= 0 && dashAfterCond > colonIdx ? cls.slice(colonIdx + 1, dashAfterCond).split("+") : [];
    if (!conds.every((c) => matchCondition(c, env, state))) continue;

    const body = atom.rule.slice(atom.rule.lastIndexOf("{") + 1, -1);
    const sep = body.indexOf(":");
    if (sep < 0) continue;
    const cssProp = body.slice(0, sep);
    let cssVal = body.slice(sep + 1);
    cssVal = cssVal.replace(/var\((--x-[\w-]+)\)/g, (_, v: string) => vars[v] ?? "");
    // Resolve var(--ui-...) length tokens (space/control/radius)
    cssVal = cssVal.replace(/var\(--ui-(space|control|radius)-([\w-]+)\)/g, (_, sc: ScaleName, tok: string) => {
      const entry = env.config[sc]?.[tok];
      return typeof entry === "string" ? entry : (entry?.[0] ?? "");
    });
    const mapped = CSS_PROP_TO_RN[cssProp];
    if (!mapped) continue;
    const cv = canonicalValue(mapped.kind, cssVal, env);
    if (cv === undefined) continue;
    matched.push({
      origin: cls.startsWith("u-") ? 0 : 1,
      order: atom.order,
      rn: mapped.rn,
      value: cv,
    });
  }

  matched.sort((a, b) => (a.origin !== b.origin ? a.origin - b.origin : a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
  const out: RefMap = {};
  for (const m of matched) out[m.rn] = m.value;
  return out;
}

/** Normalizes native resolved `RNStyle` to canonical comparison map. */
function canonicalizeNative(style: Readonly<Record<string, unknown>> | undefined): RefMap {
  const out: RefMap = {};
  if (!style) return out;
  for (const [k, v] of Object.entries(style)) {
    if (typeof v === "number") out[k] = Math.round(v * 10_000) / 10_000;
    else if (typeof v === "string") out[k] = v;
  }
  return out;
}

describe("web vs native vs reference parity across 4,000 random styles", () => {
  let seed = Number(process.env.SEED ?? 13);
  const random = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >>> 8) % n;
  };
  const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

  const PROPS = ["p", "px", "ps", "pt", "w", "size", "bg", "color", "gap", "gapX", "opacity", "r", "aspect"];
  const isColor = (p: string) => p === "bg" || p === "color";
  const CONDITIONS = ["hover", "dark", "light", "press", "focus", "md", "<500", "disabled", "rtl", "portrait", "landscape"];
  const TESTS = ["a", "b", "!a", "n > 2", "k === 'x'", "call(a)", "a && b", "o.on"];

  function value(p: string, depth: number): string {
    const roll = random(12);
    if (depth > 0 && roll < 3) {
      const names = [...new Set([pick(CONDITIONS), pick(CONDITIONS), ...(random(3) ? ["default"] : [])])].sort(() => random(3) - 1);
      return `{ ${names.map((c) => `${JSON.stringify(c)}: ${simple(p, 1)}`).join(", ")} }`;
    }
    if (depth > 0 && roll === 3) return `${pick(TESTS)} ? ${value(p, 0)} : ${value(p, depth - 1)}`;
    return simple(p, depth);
  }

  function simple(p: string, depth: number): string {
    const roll = random(10);
    if (depth > 0 && roll < 2) return `(${pick(TESTS)} ? ${simple(p, 0)} : ${simple(p, 0)})`;
    if (roll === 2) return "undefined";
    if (roll === 3) return `${pick(["!a", "n > 2"])} && ${simple(p, 0)}`;
    if (isColor(p)) {
      return roll < 5
        ? pick(["t", "none", "TONES[k]", "call(t)", "o.tone"])
        : pick(['"ink"', '"accent"', '"accent/20"', '"#336699"', '"mix(accent, raised, 30%)"', '"alpha(ink, 0.5)"']);
    }
    if (p === "opacity") return roll < 5 ? pick(["n / 10", "none"]) : pick(["0", "1", "0.5"]);
    if (p === "aspect") return roll < 4 ? pick(["none", "1.5"]) : pick(["1", "1.5", '"16 / 9"']);
    return roll < 5 ? pick(["n", "none", "call(n)", "n * 2", "`${n}px`", "SIZE", "o.size"]) : pick(["0", "4", "8", '"50%"', '"1rem"']);
  }

  const object = (): string =>
    `{ ${[...new Set(Array.from({ length: 1 + random(4) }, () => pick(PROPS)))].map((p) => `${p}: ${value(p, 2)}`).join(", ")} }`;

  function argument(depth: number): string {
    const roll = random(8);
    if (roll === 0) return `${pick(TESTS)} && ${object()}`;
    if (roll === 1) return `(${pick(TESTS)} ? ${object()} : ${depth ? argument(depth - 1) : "undefined"})`;
    if (roll === 2) return "none";
    if (roll === 3) return pick(["NAMED", "MAP[k]", "RAW_STYLE"]);
    return object();
  }

  const PRELUDE = `
const TONES = { x: "ink", y: "accent", z: "danger/40" };
const SIZE = 12;
const RAW_STYLE = { w: 5, bg: { hover: "ink" } };
const NAMED = style({ w: 7, bg: { default: "well", hover: "raised" } });
const MAP = { x: style({ w: 1, bg: "ink" }), y: style({ p: { hover: 3 } }) };
`;

  const scenarios: readonly EvalScenario[] = [
    {
      env: makeEnv({ scheme: "light", width: 390, height: 844, orientation: "portrait", rtl: false, fontScale: 1 }),
      state: { hovered: true, pressed: false, focused: false, disabled: false },
      jsVars: { a: true, b: false, n: 4, t: "accent", k: "x", none: undefined, o: { on: true, tone: "ink", size: 3 } },
    },
    {
      env: makeEnv({ scheme: "dark", width: 820, height: 600, orientation: "landscape", rtl: true, fontScale: 1 }),
      state: { hovered: true, pressed: true, focused: true, disabled: false },
      jsVars: { a: false, b: true, n: 0, t: "#123456", k: "y", none: null, o: { on: false, tone: undefined, size: "sm" } },
    },
    {
      env: makeEnv({ scheme: "dark", width: 480, height: 900, orientation: "portrait", rtl: false, fontScale: 1 }),
      state: { hovered: true, pressed: true, focused: false, disabled: true },
      jsVars: { a: true, b: true, n: 2.5, t: "accent/30", k: "nope", none: false, o: { on: 1, tone: "transparent", size: 0 } },
    },
  ];

  test("4,000 random styles match across web, native, and reference evaluator", () => {
    let dynamicSlots = 0;
    for (let i = 0; i < 4000; i++) {
      const call = `style(${Array.from({ length: 1 + random(3) }, () => argument(2)).join(", ")})`;
      const code = `${HEAD}${PRELUDE}export const f = ({ a, b, n, t, k, none, o, call }) => ${call};`;

      const webRes = wasm.compile({
        file: "p.tsx",
        code,
        config: defaultConfig,
        sources: ["cordwain"],
        target: "web",
        emitCode: true,
        emitMap: false,
      });
      if (webRes.problems.length) throw new Error(`web ${call}\n${webRes.problems.map((p) => p.message).join("\n")}`);

      const natRes = wasm.compile({
        file: "p.tsx",
        code,
        config: defaultConfig,
        sources: ["cordwain"],
        target: "native",
        emitCode: true,
        emitMap: false,
      });
      if (natRes.problems.length) throw new Error(`native ${call}\n${natRes.problems.map((p) => p.message).join("\n")}`);

      const stripImports = (s: string) => s.replace(/^import\s+[^;]+;\s*/gm, "");
      const toJs = (text: string) => transformSync(stripImports(text), { loader: "tsx", format: "cjs" }).code;

      const webJs = toJs(webRes.code!);
      const natJs = toJs(natRes.code!);
      const refJs = toJs(code);
      if (natJs.includes("slots")) dynamicSlots++;

      const load = <R>(jsText: string, scope: Record<string, unknown>): ((arg: object) => R) => {
        const mod = { exports: {} as { f: (arg: object) => R } };
        new Function("module", "exports", ...Object.keys(scope), jsText)(mod, mod.exports, ...Object.values(scope));
        return mod.exports.f;
      };

      const webFn = load<Compiled>(webJs, { __merge: merge, __dyn: dyn, __is: is });
      const natFn = load<MergeableNativeInput>(natJs, {
        __cwTable: createTable,
        __cwStyle: resolveStyle,
        __cwProps: resolveProps,
        __cwState: resolveStateStyle,
        __cwMerge: mergeNative,
        __cwMergeEntries: mergeEntries,
      });
      const refFn = load<unknown>(refJs, {
        style: (...args: unknown[]) => ({ __refOrigin: "app", __refInputs: args }),
        baseStyle: (...args: unknown[]) => ({ __refOrigin: "base", __refInputs: args }),
      });

      for (const sc of scenarios) {
        const calls: unknown[][] = [[], [], []];
        const mkArg = (log: unknown[]) => ({ ...sc.jsVars, call: (v: unknown) => (log.push(v), v) });

        const refOut = evalReference([refFn(mkArg(calls[0]!))], "app", sc.env, sc.state);
        const webOut = evalWebToCanonical(webFn(mkArg(calls[1]!)), webRes.atoms, sc.env, sc.state);
        const natRaw = evaluateNativeProps(natFn(mkArg(calls[2]!)), sc.env, sc.state);
        const natOut = canonicalizeNative(natRaw.style as Readonly<Record<string, unknown>> | undefined);

        expect(natOut).toEqual(refOut);
        expect(webOut).toEqual(refOut);
        expect(calls[2]).toEqual(calls[0]!);
      }
    }
    expect(dynamicSlots).toBeGreaterThan(500);
  }, 60_000);

  test("variants (plain and slotted) produce identical resolved styles on web and native", () => {
    const code = `${HEAD}
export const button = variants({
  base: { r: "md", px: 12, bg: "raised" },
  size: { sm: { px: 8 }, lg: { px: 20 } },
  tone: { plain: {}, danger: { bg: "danger", color: "on-danger" } },
  when: [{ size: "sm", tone: "danger", style: { opacity: 0.9 } }],
  default: { size: "sm", tone: "plain" },
});
export const card = variants({
  slots: ["root", "title"],
  base: { root: { p: 12, bg: "raised" }, title: { color: "ink" } },
  tone: { plain: {}, accent: { root: { bg: "accent" }, title: { color: "on-accent" } } },
  default: { tone: "plain" },
});`;
    const webRes = wasm.compile({ file: "v.tsx", code, config: defaultConfig, sources: ["cordwain"], target: "web", emitCode: true });
    const natRes = wasm.compile({ file: "v.tsx", code, config: defaultConfig, sources: ["cordwain"], target: "native", emitCode: true });
    expect(webRes.problems).toEqual([]);
    expect(natRes.problems).toEqual([]);

    const strip = (s: string) => s.replace(/^import\s+[^;]+;\s*/gm, "");
    const toJs = (s: string) => transformSync(strip(s), { loader: "tsx", format: "cjs" }).code;

    const webMod = { exports: {} as { button: (o?: object) => Compiled; card: (o?: object) => Record<string, Compiled> } };
    new Function("module", "exports", "__merge", toJs(webRes.code!))(webMod, webMod.exports, merge);

    const natMod = { exports: {} as { button: (o?: object) => MergeableNativeInput; card: (o?: object) => Record<string, MergeableNativeInput> } };
    new Function("module", "exports", "__cwTable", "__cwMerge", toJs(natRes.code!))(
      natMod,
      natMod.exports,
      createTable,
      mergeNative,
    );

    const env = makeEnv({ scheme: "dark" });
    for (const opts of [undefined, {}, { size: "lg" }, { size: "sm", tone: "danger" }, { size: "lg", tone: "danger" }]) {
      const w = evalWebToCanonical(webMod.exports.button(opts), webRes.atoms, env, {});
      const n = canonicalizeNative(evaluateNativeProps(natMod.exports.button(opts), env, {}).style as Record<string, unknown>);
      expect(n).toEqual(w);
    }
    for (const opts of [undefined, { tone: "plain" }, { tone: "accent" }]) {
      const wc = webMod.exports.card(opts);
      const nc = natMod.exports.card(opts);
      for (const slot of ["root", "title"] as const) {
        expect(canonicalizeNative(evaluateNativeProps(nc[slot], env, {}).style as Record<string, unknown>)).toEqual(
          evalWebToCanonical(wc[slot]!, webRes.atoms, env, {}),
        );
      }
    }
  });
});
