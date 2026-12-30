/**
 * Frozen StyleSheet-shaped native style tables, slot evaluation, and runtime merging
 * for React Native 0.8x New Architecture.
 */
import {
  formatRgba,
  parseBoxShadow,
  parseColor,
  resolveColorString,
  resolveGradientString,
  resolveScaleToken,
  type BoxShadowValue,
  type TokenLookup,
} from "./color";
import {
  DEP_CONTRAST,
  DEP_GROUP,
  DEP_ORIENTATION,
  DEP_PEER,
  DEP_REDUCED,
  DEP_RTL,
  DEP_SCHEME,
  DEP_SIZE,
  DEP_STATE,
  DEP_TEXT_SIZE,
  DEP_THEME,
  DEP_TOUCH,
  getNativeEnv,
  useEnv,
  type NativeEnv,
} from "./env";
import type { ScaleName } from "../style/config";

export type NativeStyleValue =
  | number
  | string
  | boolean
  | readonly BoxShadowValue[]
  | readonly Record<string, number | string>[]
  | readonly string[]
  | { readonly width: number; readonly height: number };

export type RNStyle = Readonly<Record<string, NativeStyleValue>>;

export interface RawTokenBinding {
  readonly k: string;
  readonly e: string;
  readonly p?: string;
}

export type RawDynVal =
  | { readonly k: "fluid"; readonly min: number; readonly max: number; readonly minW: number; readonly maxW: number }
  | { readonly k: "vp"; readonly v: number; readonly a: "w" | "h" }
  | { readonly k: "font"; readonly v: number }
  | { readonly k: "minH"; readonly v: number }
  | { readonly k: "lh"; readonly f: number }
  | { readonly k: "align"; readonly end: boolean };

export interface RawCondRule {
  readonly c: readonly string[];
  readonly r: string;
  readonly s?: RNStyle;
  readonly light?: RNStyle;
  readonly dark?: RNStyle;
  readonly themes?: Readonly<Record<string, RNStyle>>;
  readonly tok?: Readonly<Record<string, RawTokenBinding>>;
  readonly dyn?: Readonly<Record<string, RawDynVal>>;
  readonly props?: Readonly<Record<string, NativeStyleValue>>;
  readonly motion?: Readonly<Record<string, string>>;
}

export interface RawSlotSpec {
  readonly p: string;
  readonly lh: string;
  readonly m: number;
  readonly sc: string;
  readonly r: string;
  readonly c?: readonly string[];
}

export interface RawTableEntry {
  readonly o: 0 | 1; // 0 = base, 1 = app
  readonly deps: number;
  readonly s?: RNStyle;
  readonly light?: RNStyle;
  readonly dark?: RNStyle;
  readonly themes?: Readonly<Record<string, RNStyle>>;
  readonly tok?: Readonly<Record<string, RawTokenBinding>>;
  readonly dyn?: Readonly<Record<string, RawDynVal>>;
  readonly props?: Readonly<Record<string, NativeStyleValue>>;
  readonly motion?: Readonly<Record<string, string>>;
  readonly rules?: readonly RawCondRule[];
  readonly slots?: readonly RawSlotSpec[];
  readonly keys?: readonly string[];
}

export interface FrozenCondRule {
  readonly c: readonly string[];
  readonly r: string;
  readonly s?: RNStyle;
  readonly light?: RNStyle;
  readonly dark?: RNStyle;
  readonly themes?: Readonly<Record<string, RNStyle>>;
  readonly tok?: Readonly<Record<string, RawTokenBinding>>;
  readonly dyn?: Readonly<Record<string, RawDynVal>>;
  readonly props?: Readonly<Record<string, NativeStyleValue>>;
  readonly motion?: Readonly<Record<string, string>>;
}

export interface FrozenTableEntry {
  readonly __cwTableEntry: true;
  readonly o: 0 | 1;
  readonly deps: number;
  readonly s?: RNStyle;
  readonly light?: RNStyle;
  readonly dark?: RNStyle;
  readonly themes?: Readonly<Record<string, RNStyle>>;
  readonly tok?: Readonly<Record<string, RawTokenBinding>>;
  readonly dyn?: Readonly<Record<string, RawDynVal>>;
  readonly props?: Readonly<Record<string, NativeStyleValue>>;
  readonly motion?: Readonly<Record<string, string>>;
  readonly rules?: readonly FrozenCondRule[];
  readonly slots?: readonly RawSlotSpec[];
  readonly keys?: readonly string[];
  /** Pre-frozen `{ style: s }` fast-path props object for static-only entries. */
  readonly p: Readonly<{ readonly style?: RNStyle; readonly __cw: FrozenTableEntry }>;
}

export interface InteractionState {
  readonly pressed?: boolean;
  readonly hovered?: boolean;
  readonly focused?: boolean;
  readonly disabled?: boolean;
  readonly selected?: boolean;
  readonly checked?: boolean;
  readonly open?: boolean;
  readonly invalid?: boolean;
  readonly within?: boolean;
  readonly enter?: boolean;
}

export type SlottedEntry = readonly [FrozenTableEntry, readonly unknown[]];

/** One compiler run whose sibling entries already resolved overrides at build time (no cross-reset). */
export interface NativeBundle {
  readonly __cwBundle: true;
  readonly items: readonly (FrozenTableEntry | SlottedEntry)[];
}

export type NativeDescriptor = FrozenTableEntry | SlottedEntry | NativeBundle;

export interface NativeStyleProps {
  readonly style?: RNStyle | readonly (RNStyle | undefined | null | false)[];
  readonly numberOfLines?: number;
  readonly ellipsizeMode?: string;
  readonly __cw?: NativeDescriptor | readonly NativeDescriptor[];
  readonly __slots?: readonly unknown[];
  readonly __motion?: Readonly<Record<string, string>>;
  readonly [key: string]: unknown;
}

export type MergeableNativeInput =
  | FrozenTableEntry
  | SlottedEntry
  | NativeBundle
  | NativeStyleProps
  | null
  | undefined
  | false
  | "";

export interface StyleSheetLike {
  create<T extends Record<string, RNStyle>>(styles: T): T;
}

let styleSheetImpl: StyleSheetLike = {
  create<T extends Record<string, RNStyle>>(styles: T): T {
    const out: Record<string, RNStyle> = {};
    for (const [k, v] of Object.entries(styles)) {
      out[k] = Object.freeze({ ...v });
    }
    return Object.freeze(out) as T;
  },
};

/** Plugs React Native's `StyleSheet` into Cordwain so all table entries become real frozen `StyleSheet.create` objects. */
export function registerStyleSheet(sheet: StyleSheetLike): void {
  styleSheetImpl = sheet;
}

function freezeStyle(s: RNStyle | undefined): RNStyle | undefined {
  if (!s) return undefined;
  return styleSheetImpl.create({ _: s })._;
}

/**
 * Builds frozen `StyleSheet`-shaped table entries once at module load time.
 * Called by compiled native output: `const __cw = __cwTable({ t0: ..., t1: ... });`.
 */
export function createTable<const T extends Record<string, RawTableEntry>>(
  raw: T,
): Readonly<{ readonly [K in keyof T]: FrozenTableEntry }> {
  // Batch all static objects into one StyleSheet.create call for RN bridge efficiency.
  const batch: Record<string, RNStyle> = {};
  let seq = 0;
  const stash = (s: RNStyle | undefined): string | undefined => {
    if (!s) return undefined;
    const id = `s${seq++}`;
    batch[id] = s;
    return id;
  };

  interface PendingRule {
    readonly raw: RawCondRule;
    readonly sId?: string;
    readonly lId?: string;
    readonly dId?: string;
    readonly tIds?: Record<string, string>;
  }
  interface PendingEntry {
    readonly key: string;
    readonly raw: RawTableEntry;
    readonly sId?: string;
    readonly lId?: string;
    readonly dId?: string;
    readonly tIds?: Record<string, string>;
    readonly rules?: PendingRule[];
  }

  const pending: PendingEntry[] = [];
  for (const [key, entry] of Object.entries(raw)) {
    const tIds = entry.themes
      ? Object.fromEntries(Object.entries(entry.themes).map(([tn, ts]) => [tn, stash(ts)!]))
      : undefined;
    const rules = entry.rules?.map((r) => ({
      raw: r,
      sId: stash(r.s),
      lId: stash(r.light),
      dId: stash(r.dark),
      tIds: r.themes
        ? Object.fromEntries(Object.entries(r.themes).map(([tn, ts]) => [tn, stash(ts)!]))
        : undefined,
    }));
    pending.push({
      key,
      raw: entry,
      sId: stash(entry.s),
      lId: stash(entry.light),
      dId: stash(entry.dark),
      tIds,
      rules,
    });
  }

  const created = seq > 0 ? styleSheetImpl.create(batch) : ({} as Record<string, RNStyle>);
  const out: Record<string, FrozenTableEntry> = {};

  for (const item of pending) {
    const s = item.sId ? created[item.sId] : undefined;
    const light = item.lId ? created[item.lId] : undefined;
    const dark = item.dId ? created[item.dId] : undefined;
    const themes = item.tIds
      ? Object.freeze(
          Object.fromEntries(Object.entries(item.tIds).map(([tn, id]) => [tn, created[id]!])),
        )
      : undefined;
    const rules = item.rules
      ? Object.freeze(
          item.rules.map((pr) =>
            Object.freeze({
              c: Object.freeze([...pr.raw.c]),
              r: pr.raw.r,
              ...(pr.sId ? { s: created[pr.sId] } : {}),
              ...(pr.lId ? { light: created[pr.lId] } : {}),
              ...(pr.dId ? { dark: created[pr.dId] } : {}),
              ...(pr.tIds
                ? {
                    themes: Object.freeze(
                      Object.fromEntries(Object.entries(pr.tIds).map(([tn, id]) => [tn, created[id]!])),
                    ),
                  }
                : {}),
              ...(pr.raw.tok ? { tok: Object.freeze({ ...pr.raw.tok }) } : {}),
              ...(pr.raw.dyn ? { dyn: Object.freeze({ ...pr.raw.dyn }) } : {}),
              ...(pr.raw.props ? { props: Object.freeze({ ...pr.raw.props }) } : {}),
              ...(pr.raw.motion ? { motion: Object.freeze({ ...pr.raw.motion }) } : {}),
            }),
          ),
        )
      : undefined;

    const frozen: {
      __cwTableEntry: true;
      o: 0 | 1;
      deps: number;
      s?: RNStyle;
      light?: RNStyle;
      dark?: RNStyle;
      themes?: Readonly<Record<string, RNStyle>>;
      tok?: Readonly<Record<string, RawTokenBinding>>;
      dyn?: Readonly<Record<string, RawDynVal>>;
      props?: Readonly<Record<string, NativeStyleValue>>;
      motion?: Readonly<Record<string, string>>;
      rules?: readonly FrozenCondRule[];
      slots?: readonly RawSlotSpec[];
      keys?: readonly string[];
      p: Readonly<{ readonly style?: RNStyle; readonly __cw: FrozenTableEntry }>;
    } = {
      __cwTableEntry: true,
      o: item.raw.o,
      deps: item.raw.deps,
      ...(s ? { s } : {}),
      ...(light ? { light } : {}),
      ...(dark ? { dark } : {}),
      ...(themes ? { themes } : {}),
      ...(item.raw.tok ? { tok: Object.freeze({ ...item.raw.tok }) } : {}),
      ...(item.raw.dyn ? { dyn: Object.freeze({ ...item.raw.dyn }) } : {}),
      ...(item.raw.props ? { props: Object.freeze({ ...item.raw.props }) } : {}),
      ...(item.raw.motion ? { motion: Object.freeze({ ...item.raw.motion }) } : {}),
      ...(rules ? { rules } : {}),
      ...(item.raw.slots ? { slots: Object.freeze([...item.raw.slots]) } : {}),
      ...(item.raw.keys ? { keys: Object.freeze([...item.raw.keys]) } : {}),
      p: undefined as unknown as Readonly<{ readonly style?: RNStyle; readonly __cw: FrozenTableEntry }>,
    };
    frozen.p = Object.freeze(s ? { style: s, __cw: frozen } : { __cw: frozen });
    out[item.key] = Object.freeze(frozen);
  }

  return Object.freeze(out) as Readonly<{ readonly [K in keyof T]: FrozenTableEntry }>;
}

/** Evaluates a single condition name against `(env, state)`. */
export function matchCondition(name: string, env: NativeEnv, state?: InteractionState): boolean {
  switch (name) {
    case "native":
      return true;
    case "ios":
      return env.platform === "ios";
    case "android":
      return env.platform === "android";
    case "web":
      return false;
    case "rtl":
      return env.rtl;
    case "light":
      return env.scheme === "light";
    case "dark":
      return env.scheme === "dark";
    case "portrait":
      return env.orientation === "portrait";
    case "landscape":
      return env.orientation === "landscape";
    case "contrast":
      return env.highContrast;
    case "touch":
      return env.touch;
    case "reduced":
      return env.reducedMotion;
    case "hover":
      return Boolean(state?.hovered && !state?.disabled);
    case "press":
      return Boolean(state?.pressed && !state?.disabled);
    case "focus":
      return Boolean(state?.focused);
    case "disabled":
      return Boolean(state?.disabled);
    case "selected":
      return Boolean(state?.selected);
    case "checked":
      return Boolean(state?.checked);
    case "open":
      return Boolean(state?.open);
    case "invalid":
      return Boolean(state?.invalid);
    case "within":
      return Boolean(state?.within);
    case "enter":
      return Boolean(state?.enter);
    case "groupHover":
      return Boolean(env.groups?.default?.hover);
    case "peerHover":
      return Boolean(env.peers?.default?.hover);
    case "peerFocus":
      return Boolean(env.peers?.default?.focus);
    case "peerChecked":
      return Boolean(env.peers?.default?.checked);
  }

  if (name.startsWith("groupHover/")) {
    return Boolean(env.groups?.[name.slice(11)]?.hover);
  }
  if (name.startsWith("groupFocus/")) {
    return Boolean(env.groups?.[name.slice(11)]?.focus);
  }
  if (name.startsWith("peerHover/")) {
    return Boolean(env.peers?.[name.slice(10)]?.hover);
  }
  if (name.startsWith("peerChecked/")) {
    return Boolean(env.peers?.[name.slice(12)]?.checked);
  }

  const isContainer = name.startsWith("@");
  const text = isContainer ? name.slice(1) : name;
  const w = isContainer ? (env.containerWidth ?? env.width) : env.width;
  const screenPx = env.config.screens[text];
  if (screenPx !== undefined) return w >= screenPx;
  if (text.startsWith(">=")) return w >= Number(text.slice(2));
  if (text.startsWith("<")) return w < Number(text.slice(1));
  return false;
}

function matchAllConditions(conds: readonly string[] | undefined, env: NativeEnv, state?: InteractionState): boolean {
  if (!conds || conds.length === 0) return true;
  for (let i = 0; i < conds.length; i++) {
    if (!matchCondition(conds[i]!, env, state)) return false;
  }
  return true;
}

function evalDynVal(spec: RawDynVal, env: NativeEnv, currentFontSize?: number): NativeStyleValue {
  switch (spec.k) {
    case "fluid": {
      const span = Math.max(1, spec.maxW - spec.minW);
      const t = Math.max(0, Math.min(1, (env.width - spec.minW) / span));
      return Math.round((spec.min + (spec.max - spec.min) * t) * 100) / 100;
    }
    case "vp": {
      const basis = spec.a === "w" ? env.width : env.height;
      return Math.round(((spec.v / 100) * basis) * 100) / 100;
    }
    case "font":
      // React Native applies the reader’s scale to font size and line height.
      return spec.v;
    case "minH": {
      const scale = env.fontScale > 1 ? env.fontScale : 1;
      return Math.round(spec.v * scale * 100) / 100;
    }
    case "lh": {
      const fs = currentFontSize ?? 16;
      return Math.round(spec.f * fs * 100) / 100;
    }
    case "align":
      return env.rtl ? (spec.end ? "left" : "right") : spec.end ? "right" : "left";
  }
}

function evalTokenBinding(tb: RawTokenBinding, env: NativeEnv): NativeStyleValue | undefined {
  const ctx: TokenLookup = {
    config: env.config,
    scheme: env.scheme,
    theme: env.theme,
    customTokens: env.customTokens,
  };
  if (tb.k === "color") return resolveColorString(tb.e, ctx);
  if (tb.k === "shadow") return parseBoxShadow(tb.e, ctx);
  if (tb.k === "gradient") return resolveGradientString(tb.e, ctx);
  if (tb.k === "text") {
    const ts = env.config.text[tb.e];
    if (!ts) return undefined;
    if (tb.p === "weight") {
      const w = Number(ts.weight);
      return Number.isFinite(w) ? String(Math.min(9, Math.max(1, Math.round(w / 100))) * 100) : String(ts.weight);
    }
    const raw = tb.p === "size" ? ts.size : ts.line;
    const px = Number(raw.replace(/px$/, ""));
    return Number.isFinite(px) ? Math.round(px * 100) / 100 : undefined;
  }
  return undefined;
}

function evalSlotValue(rawVal: unknown, spec: RawSlotSpec, env: NativeEnv): NativeStyleValue | undefined {
  if (rawVal === undefined || rawVal === null || rawVal === false || rawVal === "") return undefined;
  const ctx: TokenLookup = {
    config: env.config,
    scheme: env.scheme,
    theme: env.theme,
    customTokens: env.customTokens,
  };
  // mode: 0 color, 1 length, 2 number/raw, 3 text, 4 minH, 5 aspect
  if (spec.m === 0) {
    const s = String(rawVal).trim();
    const rgba = parseColor(s, ctx);
    return rgba ? formatRgba(rgba) : s;
  }
  if (spec.m === 5) {
    if (typeof rawVal === "number") return rawVal;
    const s = String(rawVal).trim();
    const slash = s.indexOf("/");
    if (slash > 0) {
      const a = Number(s.slice(0, slash));
      const b = Number(s.slice(slash + 1));
      if (Number.isFinite(a) && Number.isFinite(b) && b > 0) return Math.round((a / b) * 10_000) / 10_000;
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : undefined;
  }
  if (spec.m === 3) {
    const ts = env.config.text[String(rawVal)];
    if (!ts) return undefined;
    if (spec.sc === "weight") {
      const w = Number(ts.weight);
      return Number.isFinite(w) ? String(Math.min(9, Math.max(1, Math.round(w / 100))) * 100) : String(ts.weight);
    }
    const raw = spec.sc === "size" ? ts.size : ts.line;
    const px = Number(raw.replace(/px$/, ""));
    return Number.isFinite(px) ? Math.round(px * 100) / 100 : undefined;
  }
  if (spec.m === 1 || spec.m === 4) {
    let numVal: number | string | undefined;
    if (typeof rawVal === "number") {
      numVal = rawVal;
    } else {
      const s = String(rawVal).trim();
      if (s === "auto" || s === "none" || s.endsWith("%")) {
        numVal = s;
      } else if (s.startsWith("fluid(") && s.endsWith(")")) {
        const parts = s.slice(6, -1).split(",").map((x) => Number(x.trim().replace(/px$/, "")));
        if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          const minW = parts[2] ?? 375;
          const maxW = parts[3] ?? 1280;
          const t = Math.max(0, Math.min(1, (env.width - minW) / Math.max(1, maxW - minW)));
          numVal = Math.round((parts[0]! + (parts[1]! - parts[0]!) * t) * 100) / 100;
        }
      } else {
        const neg = s.startsWith("-");
        const tok = neg ? s.slice(1) : s;
        const resolved = spec.sc ? resolveScaleToken(spec.sc as ScaleName, tok, ctx) : undefined;
        const src = resolved ?? s;
        if (src.endsWith("rem") || src.endsWith("em")) {
          const n = Number(src.slice(0, src.endsWith("rem") ? -3 : -2));
          const scale = spec.p === "fontSize" || spec.p === "lineHeight" ? 1 : env.fontScale;
          if (Number.isFinite(n)) numVal = Math.round(n * 16 * scale * 100) / 100;
        } else if (src.endsWith("px")) {
          const n = Number(src.slice(0, -2));
          if (Number.isFinite(n)) numVal = neg && resolved ? -n : n;
        } else {
          const n = Number(src);
          if (Number.isFinite(n)) numVal = neg && resolved ? -n : n;
          else numVal = src;
        }
      }
    }
    if (spec.m === 4 && typeof numVal === "number" && env.fontScale > 1) {
      return Math.round(numVal * env.fontScale * 100) / 100;
    }
    return numVal;
  }
  if (typeof rawVal === "number") return rawVal;
  return String(rawVal);
}

function pickBaseStyle(
  obj: { readonly s?: RNStyle; readonly light?: RNStyle; readonly dark?: RNStyle; readonly themes?: Readonly<Record<string, RNStyle>> },
  env: NativeEnv,
): RNStyle | undefined {
  if (obj.s) return obj.s;
  if (obj.themes && env.theme in obj.themes) return obj.themes[env.theme];
  return env.scheme === "dark" ? obj.dark : obj.light;
}

function evalBaseOfEntry(
  entry: FrozenTableEntry,
  env: NativeEnv,
  slots: readonly unknown[] | undefined,
  out: Record<string, NativeStyleValue>,
): void {
  const base = pickBaseStyle(entry, env);
  if (base) Object.assign(out, base);
  if (env.customTokens && entry.tok) {
    for (const [prop, tb] of Object.entries(entry.tok)) {
      const v = evalTokenBinding(tb, env);
      if (v !== undefined) out[prop] = v;
    }
  }
  if (entry.dyn) {
    const fs = typeof out.fontSize === "number" ? out.fontSize : undefined;
    for (const [prop, spec] of Object.entries(entry.dyn)) {
      out[prop] = evalDynVal(spec, env, fs);
    }
  }
  if (entry.slots && slots) {
    for (let i = 0; i < entry.slots.length; i++) {
      const sp = entry.slots[i]!;
      if (sp.c && sp.c.length > 0) continue;
      const val = evalSlotValue(slots[i], sp, env);
      if (val !== undefined) out[sp.p] = val;
    }
  }
}

function evalRuleProps(rule: FrozenCondRule, env: NativeEnv, currentFontSize?: number): Record<string, NativeStyleValue> {
  const rs = pickBaseStyle(rule, env);
  const out: Record<string, NativeStyleValue> = rs ? { ...rs } : {};
  if (env.customTokens && rule.tok) {
    for (const [prop, tb] of Object.entries(rule.tok)) {
      const v = evalTokenBinding(tb, env);
      if (v !== undefined) out[prop] = v;
    }
  }
  if (rule.dyn) {
    const fs = typeof out.fontSize === "number" ? out.fontSize : currentFontSize;
    for (const [prop, spec] of Object.entries(rule.dyn)) {
      out[prop] = evalDynVal(spec, env, fs);
    }
  }
  return out;
}

/**
 * Resolves a frozen `FrozenTableEntry` to an RN `StyleSheet` object.
 * Fast path: returns the pre-frozen `StyleSheet.create` reference directly with ZERO allocations
 * when no rules, dynamic slots, runtime fontScale/fluid overrides, or ad-hoc customTokens apply!
 */
export function resolveStyle(
  entry: FrozenTableEntry,
  envOrNull: NativeEnv | null,
  slots?: readonly unknown[],
  state?: InteractionState,
): RNStyle | undefined {
  const env = envOrNull ?? getNativeEnv();
  const base = pickBaseStyle(entry, env);
  const hasCustom = Boolean(env.customTokens && entry.tok);
  const needsDyn =
    Boolean(entry.dyn) &&
    (env.fontScale !== 1 || env.rtl || Object.values(entry.dyn!).some((d) => d.k === "fluid" || d.k === "vp" || d.k === "lh"));
  const hasRules = Boolean(entry.rules && entry.rules.length > 0);
  const hasSlots = Boolean(entry.slots && entry.slots.length > 0 && slots);

  // Zero-allocation fast path!
  if (!hasCustom && !needsDyn && !hasRules && !hasSlots) {
    return base;
  }

  const out: Record<string, NativeStyleValue> = {};
  evalBaseOfEntry(entry, env, slots, out);

  // Collect conditional slots (if any) so rules and conditional slots apply in exact rank order.
  let condSlots: { readonly r: string; readonly p: string; readonly v: NativeStyleValue }[] | undefined;
  if (entry.slots && slots) {
    for (let i = 0; i < entry.slots.length; i++) {
      const sp = entry.slots[i]!;
      if (!sp.c || sp.c.length === 0) continue;
      if (!matchAllConditions(sp.c, env, state)) continue;
      const val = evalSlotValue(slots[i], sp, env);
      if (val !== undefined) {
        (condSlots ??= []).push({ r: sp.r, p: sp.p, v: val });
      }
    }
  }

  if (!condSlots) {
    if (entry.rules) {
      for (let i = 0; i < entry.rules.length; i++) {
        const rule = entry.rules[i]!;
        if (!matchAllConditions(rule.c, env, state)) continue;
        const fs = typeof out.fontSize === "number" ? out.fontSize : undefined;
        Object.assign(out, evalRuleProps(rule, env, fs));
      }
    }
  } else {
    const items: { readonly r: string; readonly seq: number; readonly apply: () => void }[] = [];
    let seq = 0;
    if (entry.rules) {
      for (let i = 0; i < entry.rules.length; i++) {
        const rule = entry.rules[i]!;
        if (!matchAllConditions(rule.c, env, state)) continue;
        items.push({
          r: rule.r,
          seq: seq++,
          apply: () => {
            const fs = typeof out.fontSize === "number" ? out.fontSize : undefined;
            Object.assign(out, evalRuleProps(rule, env, fs));
          },
        });
      }
    }
    for (const cs of condSlots) {
      items.push({
        r: cs.r,
        seq: seq++,
        apply: () => {
          out[cs.p] = cs.v;
        },
      });
    }
    items.sort((a, b) => (a.r < b.r ? -1 : a.r > b.r ? 1 : a.seq - b.seq));
    for (const it of items) it.apply();
  }
  return out;
}

/** Resolves style inside `<Pressable style={(s) => resolveStateStyle(...)} />`. */
export function resolveStateStyle(
  entry: FrozenTableEntry,
  envOrNull: NativeEnv | null,
  state: InteractionState,
  slots?: readonly unknown[],
): RNStyle | undefined {
  return resolveStyle(entry, envOrNull, slots, state);
}

/** Resolves full RN props (`style`, `numberOfLines`, `ellipsizeMode`, `__motion`, `__cw`). */
export function resolveProps(
  entry: FrozenTableEntry,
  envOrNull: NativeEnv | null,
  slots?: readonly unknown[],
  state?: InteractionState,
): NativeStyleProps {
  const env = envOrNull ?? getNativeEnv();
  const style = resolveStyle(entry, env, slots, state);
  const props: Record<string, unknown> = { style, __cw: entry };
  if (slots) props.__slots = slots;
  if (entry.props) Object.assign(props, entry.props);
  if (entry.motion) props.__motion = entry.motion;
  if (entry.rules) {
    for (let i = 0; i < entry.rules.length; i++) {
      const rule = entry.rules[i]!;
      if (!matchAllConditions(rule.c, env, state)) continue;
      if (rule.props) Object.assign(props, rule.props);
      if (rule.motion) props.__motion = { ...(props.__motion as Record<string, string> | undefined), ...rule.motion };
    }
  }
  return props as NativeStyleProps;
}

function isFrozenEntry(x: unknown): x is FrozenTableEntry {
  return Boolean(x && typeof x === "object" && "__cwTableEntry" in x);
}

function isSlottedEntry(x: unknown): x is SlottedEntry {
  return (
    Array.isArray(x) &&
    x.length === 2 &&
    isFrozenEntry(x[0]) &&
    Array.isArray(x[1]) &&
    !isFrozenEntry(x[1][0])
  );
}

function isNativeBundle(x: unknown): x is NativeBundle {
  return Boolean(x && typeof x === "object" && "__cwBundle" in x);
}

/**
 * Combines sibling entries belonging to ONE compiler run (e.g. static atoms + conditional branches)
 * without cross-resetting each other; overrides within the run were already resolved at compile time.
 */
export function mergeEntries(
  ...items: readonly (FrozenTableEntry | SlottedEntry | NativeBundle | null | undefined | false)[]
): NativeBundle | null {
  const flat: (FrozenTableEntry | SlottedEntry)[] = [];
  for (const item of items) {
    if (!item) continue;
    if (isNativeBundle(item)) {
      for (const sub of item.items) flat.push(sub);
    } else {
      flat.push(item);
    }
  }
  if (flat.length === 0) return null;
  return { __cwBundle: true, items: flat };
}

type MergeChunk = NativeDescriptor | NativeStyleProps;

interface CollectedCondDecl {
  readonly o: 0 | 1;
  readonly r: string;
  readonly chunkIdx: number;
  readonly seq: number;
  readonly prop: string;
  readonly val: NativeStyleValue;
}

/**
 * Evaluates a list of ordered chunks with exact Cordwain IR cascade semantics:
 * 1. Within a single `NativeBundle` (one compiler run), siblings do not reset each other.
 * 2. Across separate chunks (right-to-left, like web `join()`), an unconditional property
 *    in a later chunk resets earlier unconditional AND conditional rules on that property
 *    within the same origin; a conditional rule shadows earlier rules with the same `(prop, condKey)`.
 * 3. `app` (`o === 1`) always beats `base` (`o === 0`).
 * 4. Within each origin, unconditional base declarations apply before conditional declarations,
 *    and conditional declarations apply in ascending `(rank, chunkIndex)` order.
 */
function evaluateChunks(
  chunks: readonly MergeChunk[],
  descriptors: readonly NativeDescriptor[],
  env: NativeEnv,
  state?: InteractionState,
): NativeStyleProps {
  const replaced: [Set<string>, Set<string>] = [new Set(), new Set()];
  const taken: [Set<string>, Set<string>] = [new Set(), new Set()];

  const uncondByOrigin: [Map<string, NativeStyleValue>, Map<string, NativeStyleValue>] = [new Map(), new Map()];
  const condDecls: CollectedCondDecl[] = [];
  const extra: Record<string, unknown> = {};
  let motion: Record<string, string> | undefined;
  let seq = 0;

  const collectLeaf = (
    entry: FrozenTableEntry,
    slots: readonly unknown[] | undefined,
    chunkIdx: number,
    hereUncond: [Set<string>, Set<string>],
    hereCond: [Set<string>, Set<string>],
  ): void => {
    const o = entry.o;
    const baseOut: Record<string, NativeStyleValue> = {};
    evalBaseOfEntry(entry, env, slots, baseOut);
    for (const [prop, val] of Object.entries(baseOut)) {
      hereUncond[o].add(prop);
      if (!replaced[o].has(prop) && !uncondByOrigin[o].has(prop)) {
        uncondByOrigin[o].set(prop, val);
      }
    }
    const baseFs = typeof baseOut.fontSize === "number" ? baseOut.fontSize : undefined;

    if (entry.rules) {
      for (let i = 0; i < entry.rules.length; i++) {
        const rule = entry.rules[i]!;
        const condKey = rule.c.join("+");
        const matched = matchAllConditions(rule.c, env, state);
        const rProps = evalRuleProps(rule, env, baseFs);
        for (const [prop, val] of Object.entries(rProps)) {
          const slotKey = `${prop}|${condKey}`;
          hereCond[o].add(slotKey);
          if (matched && !replaced[o].has(prop) && !taken[o].has(slotKey)) {
            condDecls.push({ o, r: rule.r, chunkIdx, seq: seq++, prop, val });
          }
        }
      }
    }

    if (entry.slots && slots) {
      for (let i = 0; i < entry.slots.length; i++) {
        const sp = entry.slots[i]!;
        if (!sp.c || sp.c.length === 0) continue;
        const val = evalSlotValue(slots[i], sp, env);
        if (val === undefined) continue;
        const condKey = sp.c.join("+");
        const slotKey = `${sp.p}|${condKey}`;
        hereCond[o].add(slotKey);
        if (matchAllConditions(sp.c, env, state) && !replaced[o].has(sp.p) && !taken[o].has(slotKey)) {
          condDecls.push({ o, r: sp.r, chunkIdx, seq: seq++, prop: sp.p, val });
        }
      }
    }
  };

  // Walk chunks right-to-left (mirrors web `helpers.ts` `join()`).
  for (let idx = chunks.length - 1; idx >= 0; idx--) {
    const chunk = chunks[idx]!;
    const hereUncond: [Set<string>, Set<string>] = [new Set(), new Set()];
    const hereCond: [Set<string>, Set<string>] = [new Set(), new Set()];

    if (isFrozenEntry(chunk)) {
      collectLeaf(chunk, undefined, idx, hereUncond, hereCond);
    } else if (isSlottedEntry(chunk)) {
      collectLeaf(chunk[0], chunk[1], idx, hereUncond, hereCond);
    } else if (isNativeBundle(chunk)) {
      for (const item of chunk.items) {
        if (isFrozenEntry(item)) collectLeaf(item, undefined, idx, hereUncond, hereCond);
        else collectLeaf(item[0], item[1], idx, hereUncond, hereCond);
      }
    } else {
      const st = chunk.style;
      const flatStyle: Record<string, NativeStyleValue> = {};
      if (st) {
        if (Array.isArray(st)) {
          for (const sub of st) {
            if (sub && typeof sub === "object") Object.assign(flatStyle, sub);
          }
        } else if (typeof st === "object") {
          Object.assign(flatStyle, st);
        }
      }
      for (const [prop, val] of Object.entries(flatStyle)) {
        hereUncond[1].add(prop);
        if (!replaced[1].has(prop) && !uncondByOrigin[1].has(prop)) {
          uncondByOrigin[1].set(prop, val);
        }
      }
    }

    for (const o of [0, 1] as const) {
      for (const k of hereUncond[o]) replaced[o].add(k);
      for (const k of hereCond[o]) taken[o].add(k);
    }
  }

  // Apply extra RN props & motion left-to-right (later wins).
  const applyMeta = (entry: FrozenTableEntry): void => {
    if (entry.props) Object.assign(extra, entry.props);
    if (entry.motion) motion = { ...(motion ?? {}), ...entry.motion };
    if (entry.rules) {
      for (const rule of entry.rules) {
        if (!matchAllConditions(rule.c, env, state)) continue;
        if (rule.props) Object.assign(extra, rule.props);
        if (rule.motion) motion = { ...(motion ?? {}), ...rule.motion };
      }
    }
  };
  for (const chunk of chunks) {
    if (isFrozenEntry(chunk)) applyMeta(chunk);
    else if (isSlottedEntry(chunk)) applyMeta(chunk[0]);
    else if (isNativeBundle(chunk)) {
      for (const item of chunk.items) applyMeta(isFrozenEntry(item) ? item : item[0]);
    } else {
      if (chunk.numberOfLines !== undefined) extra.numberOfLines = chunk.numberOfLines;
      if (chunk.ellipsizeMode !== undefined) extra.ellipsizeMode = chunk.ellipsizeMode;
      if (chunk.__motion) motion = { ...(motion ?? {}), ...chunk.__motion };
    }
  }

  condDecls.sort((a, b) =>
    a.o !== b.o
      ? a.o - b.o
      : a.r < b.r
        ? -1
        : a.r > b.r
          ? 1
          : a.chunkIdx !== b.chunkIdx
            ? a.chunkIdx - b.chunkIdx
            : a.seq - b.seq,
  );

  const mergedStyle: Record<string, NativeStyleValue> = {};
  for (const o of [0, 1] as const) {
    for (const [k, v] of uncondByOrigin[o]) mergedStyle[k] = v;
    for (const d of condDecls) {
      if (d.o === o) mergedStyle[d.prop] = d.val;
    }
  }

  return {
    ...extra,
    style: Object.keys(mergedStyle).length > 0 ? mergedStyle : undefined,
    ...(motion ? { __motion: motion } : {}),
    ...(descriptors.length > 0 ? { __cw: descriptors } : {}),
  };
}

/**
 * Merges multiple compiled native entries, conditional branch results, or incoming `props`
 * with exact IR precedence:
 * 1. `app` (`o === 1`) always beats `base` (`o === 0`).
 * 2. Later argument beats earlier argument.
 * 3. Unconditional longhands in a later argument clear earlier conditioned rules on that longhand.
 */
export function mergeNative(
  envOrNull: NativeEnv | null,
  ...inputs: readonly MergeableNativeInput[]
): NativeStyleProps {
  const env = envOrNull ?? getNativeEnv();
  const chunks: MergeChunk[] = [];
  const descriptors: NativeDescriptor[] = [];

  const pushInput = (item: MergeableNativeInput): void => {
    if (!item) return;
    if (isFrozenEntry(item) || isSlottedEntry(item) || isNativeBundle(item)) {
      descriptors.push(item);
      chunks.push(item);
    } else if (typeof item === "object") {
      const cw = (item as NativeStyleProps).__cw;
      if (cw) {
        if (Array.isArray(cw)) {
          for (const sub of cw) pushInput(sub);
          return;
        }
        if (isFrozenEntry(cw)) {
          const sl = (item as NativeStyleProps).__slots;
          pushInput(sl ? [cw, sl] : cw);
          return;
        }
        if (isSlottedEntry(cw) || isNativeBundle(cw)) {
          pushInput(cw);
          return;
        }
      }
      chunks.push(item);
    }
  };

  for (const inp of inputs) pushInput(inp);
  return evaluateChunks(chunks, descriptors, env);
}

/**
 * Evaluates a merged/compiled native descriptor for a specific `(env, state)`.
 * Useful in tests, Pressable state callbacks, and interactive wrappers.
 */
export function evaluateNativeProps(
  input: MergeableNativeInput,
  envOrNull: NativeEnv | null,
  state?: InteractionState,
): NativeStyleProps {
  const env = envOrNull ?? getNativeEnv();
  if (!input) return { style: undefined };
  if (isFrozenEntry(input)) return resolveProps(input, env, undefined, state);
  if (isSlottedEntry(input)) return resolveProps(input[0], env, input[1], state);
  if (isNativeBundle(input)) return evaluateChunks([input], [input], env, state);
  const cw = input.__cw;
  if (cw) {
    if (isFrozenEntry(cw)) return resolveProps(cw, env, input.__slots, state);
    if (isNativeBundle(cw)) return evaluateChunks([cw], [cw], env, state);
    if (Array.isArray(cw)) {
      return evaluateChunks(cw, cw, env, state);
    }
  }
  return input;
}

/** Computes the reactive dependency bitmask of any compiled native style input. */
export function depsOf(input: MergeableNativeInput): number {
  if (!input) return 0;
  if (isFrozenEntry(input)) return input.deps;
  if (isSlottedEntry(input)) return input[0].deps;
  if (isNativeBundle(input)) {
    let m = 0;
    for (const item of input.items) m |= isFrozenEntry(item) ? item.deps : item[0].deps;
    return m;
  }
  const cw = input.__cw;
  if (!cw) return 0;
  if (isFrozenEntry(cw)) return cw.deps;
  if (isNativeBundle(cw)) return depsOf(cw);
  if (Array.isArray(cw)) {
    let m = 0;
    for (const item of cw) m |= depsOf(item);
    return m;
  }
  return 0;
}

/** Hook for resolving an imported or prop-passed native style inside a component with one minimal subscription. */
export function useNativeStyle(input: MergeableNativeInput, state?: InteractionState): NativeStyleProps {
  const mask = depsOf(input);
  const env = useEnv(mask);
  return evaluateNativeProps(input, env, state);
}

export {
  DEP_CONTRAST,
  DEP_GROUP,
  DEP_ORIENTATION,
  DEP_PEER,
  DEP_REDUCED,
  DEP_RTL,
  DEP_SCHEME,
  DEP_SIZE,
  DEP_STATE,
  DEP_TEXT_SIZE,
  DEP_THEME,
  DEP_TOUCH,
  freezeStyle,
};
