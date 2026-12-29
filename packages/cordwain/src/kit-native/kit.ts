/**
 * What every component of the phone kit stands on: one subscription to what changes a look, a reader for the compiled
 * tables that keeps what it has made, and the small things of pressing.
 */
import { useContext, useMemo, useState, useSyncExternalStore } from "react";
import {
  DEP_CONTRAST, DEP_REDUCED, DEP_RTL, DEP_SCHEME, DEP_TEXT_SIZE, DEP_THEME, DEP_TOUCH,
  ThemeContext, connectReactNative, nativeEnvStore, parseBoxShadow, registerAnimated, resolveColorString,
  type NativeEnv, type RawTokenBinding, type ThemeContextValue, type TokenLookup,
} from "../native";
import { defaultConfig, type Config } from "../style/config";
import { AccessibilityInfo, Animated, Appearance, Dimensions, I18nManager, PixelRatio, Platform } from "#platform";
import type { Compiled, Entry, Style } from "./compiled";
import type { Insets } from "./host";
import { touchConfig } from "./touch";

export type { Style };

// Once, when the kit is first imported: the system's colour scheme, text size, direction and reduced motion, and its motion.
registerAnimated(Animated);
connectReactNative({ Platform, Appearance, Dimensions, I18nManager, PixelRatio, AccessibilityInfo });

const MASK = DEP_THEME | DEP_SCHEME | DEP_TEXT_SIZE | DEP_RTL | DEP_REDUCED | DEP_CONTRAST | DEP_TOUCH;
const subscribe = (changed: () => void) => {
  const traits = nativeEnvStore.subscribeMask(MASK, changed);
  // Heard also when a host switches themes by itself: the kit's styles are made here.
  const theme = nativeEnvStore.subscribeThemeName(changed);
  return () => {
    traits();
    theme();
  };
};
const signature = () => {
  const env = nativeEnvStore.getSnapshot();
  return `${nativeEnvStore.signatureFor(MASK)}${env.theme} ${env.scheme}`;
};

const nestedEnvs = new WeakMap<NativeEnv, WeakMap<ThemeContextValue, NativeEnv>>();
function inTheme(env: NativeEnv, theme: ThemeContextValue): NativeEnv {
  let by = nestedEnvs.get(env);
  if (!by) nestedEnvs.set(env, (by = new WeakMap()));
  let made = by.get(theme);
  if (!made) by.set(theme, (made = { ...env, theme: theme.theme, scheme: theme.scheme, customTokens: theme.customTokens ? { ...env.customTokens, ...theme.customTokens } : env.customTokens }));
  return made;
}

/** The environment a component looks right in. It renders again when something that changes a look does. */
export function useKit(): NativeEnv {
  useSyncExternalStore(subscribe, signature, signature);
  const nested = useContext(ThemeContext);
  const env = nativeEnvStore.getSnapshot();
  return nested ? inTheme(env, nested) : env;
}

export const PRESS = 1;
export const HOVER = 2;
export const FOCUS = 4;
export const DISABLED = 8;
export const SELECTED = 16;
export const CHECKED = 32;
export const OPEN = 64;
export const INVALID = 128;

function holds(condition: string, env: NativeEnv, state: number): boolean {
  switch (condition) {
    case "press": return (state & (PRESS | DISABLED)) === PRESS;
    case "hover": return (state & (HOVER | DISABLED)) === HOVER;
    case "focus": return (state & FOCUS) !== 0;
    case "disabled": return (state & DISABLED) !== 0;
    case "selected": return (state & SELECTED) !== 0;
    case "checked": return (state & CHECKED) !== 0;
    case "open": return (state & OPEN) !== 0;
    case "invalid": return (state & INVALID) !== 0;
    case "rtl": return env.rtl;
    case "dark": return env.scheme === "dark";
    case "light": return env.scheme === "light";
    case "contrast": return env.highContrast;
    case "reduced": return env.reducedMotion;
    case "touch": return env.touch;
    case "native": return true;
    default: return condition === env.platform;
  }
}

const ids = new WeakMap<object, number>();
const idOf = (value: object): number => {
  let id = ids.get(value);
  if (id === undefined) ids.set(value, (id = seen++));
  return id;
};
let seen = 1;

const keys = new WeakMap<NativeEnv, string>();
function keyOf(env: NativeEnv): string {
  let key = keys.get(env);
  if (key === undefined) {
    key = `${env.theme} ${env.scheme} ${env.fontScale} ${+env.rtl}${+env.reducedMotion}${+env.highContrast} ${env.platform} ${idOf(env.config)} ${env.customTokens ? idOf(env.customTokens) : 0}`;
    keys.set(env, key);
  }
  return key;
}

/** Tokens are read again only for what the kit was not compiled with: another theme, other tokens, another config. */
function readAgain(env: NativeEnv): TokenLookup | null {
  const own = env.theme === "system" || env.theme === "light" || env.theme === "dark";
  if (own && env.customTokens === undefined && env.config === defaultConfig) return null;
  return { config: touchConfig(env.config), scheme: env.scheme, theme: env.theme, customTokens: env.customTokens };
}

function token(binding: RawTokenBinding, config: Config, lookup: TokenLookup) {
  if (binding.k === "color") return resolveColorString(binding.e, lookup);
  if (binding.k === "shadow") return parseBoxShadow(binding.e, lookup);
  const text = binding.k === "text" ? config.text[binding.e] : undefined;
  if (!text) return undefined;
  if (binding.p === "weight") return String(Math.round(text.weight / 100) * 100);
  // Not times the reader's text size: React Native does that to every text itself.
  return Number.parseFloat(binding.p === "size" ? text.size : text.line);
}

function lay(out: Style, branch: Entry, env: NativeEnv, lookup: TokenLookup | null): void {
  Object.assign(out, branch.s ?? (env.scheme === "dark" ? branch.dark : branch.light));
  if (lookup && branch.tok) {
    for (const prop in branch.tok) {
      const value = token(branch.tok[prop]!, lookup.config, lookup);
      if (value !== undefined) out[prop] = value;
    }
  }
  for (const prop in branch.dyn) {
    const spec = branch.dyn[prop]!;
    if (spec.k === "minH") out[prop] = Math.round(spec.v * Math.max(1, env.fontScale) * 100) / 100;
    else if (spec.k === "align") out[prop] = spec.end !== env.rtl ? "right" : "left";
    else if (spec.k === "lh") out[prop] = Math.round(spec.f * (typeof out.fontSize === "number" ? out.fontSize : 16) * 100) / 100;
  }
}

/** A compiled style, or anything else, which is passed over. */
export type Part = object | false | null | undefined;
const isCompiled = (part: object): part is Compiled => "__cw" in part;
const entryOf = (part: Part): Entry | undefined => (part && isCompiled(part) ? part.__cw : undefined);

interface Node {
  next?: WeakMap<Entry, Node>;
  made?: Map<string, Style>;
}
const root: Node = {};

/** The parts laid over each other, the later one over the earlier. The same question gets the same object back. */
export function paint(env: NativeEnv, state: number, ...parts: readonly Part[]): Style {
  let node = root;
  for (const part of parts) {
    const entry = entryOf(part);
    if (!entry) continue;
    node.next ??= new WeakMap();
    let next = node.next.get(entry);
    if (!next) node.next.set(entry, (next = {}));
    node = next;
  }
  const key = `${state} ${keyOf(env)}`;
  node.made ??= new Map();
  let made = node.made.get(key);
  if (made) return made;
  made = {};
  const lookup = readAgain(env);
  for (const part of parts) {
    const entry = entryOf(part);
    if (!entry) continue;
    lay(made, entry, env, lookup);
    for (const rule of entry.rules ?? []) if (rule.c.every((c) => holds(c, env, state))) lay(made, rule, env, lookup);
  }
  // Turning a screen or dragging a text size makes new keys. They do not pile up.
  if (node.made.size > 64) node.made.clear();
  node.made.set(key, made);
  return made;
}

/** One colour of a compiled style, for what React Native takes as a prop instead of a style. */
export function colorOf(env: NativeEnv, part: Part): string | undefined {
  const color = paint(env, 0, part).color;
  return typeof color === "string" ? color : undefined;
}

/** Hover and focus of something pressed. The press itself is told by `Pressable` in its style. */
export function useTouch(disabled = false) {
  const [state, setState] = useState(0);
  const handlers = useMemo(() => {
    const set = (bit: number, on: boolean) => () => setState((s) => (on ? s | bit : s & ~bit));
    return { onHoverIn: set(HOVER, true), onHoverOut: set(HOVER, false), onFocus: set(FOCUS, true), onBlur: set(FOCUS, false) };
  }, []);
  return { state: disabled ? DISABLED : state, handlers };
}

/** What is small to look at is still large enough for a finger: 44 points. */
export function slop(height: number, width = 44): Partial<Insets> | undefined {
  if (height >= 44 && width >= 44) return undefined;
  const y = Math.max(0, Math.ceil((44 - height) / 2));
  const x = Math.max(0, Math.ceil((44 - width) / 2));
  return { top: y, bottom: y, left: x, right: x };
}

/** What `onClick` is called with: the press, with what a click on the web has to call off what follows. */
export interface ClickEvent {
  readonly type: "click";
  readonly nativeEvent: unknown;
  defaultPrevented: boolean;
  preventDefault(): void;
}
export function click(from: { readonly nativeEvent?: unknown } | undefined): ClickEvent {
  const event: ClickEvent = {
    type: "click",
    nativeEvent: from?.nativeEvent,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  return event;
}

/** An error with a code that stays, what happened and what to do. */
export const kitError = (code: `CWK${string}`, message: string) => Object.assign(new Error(`${code}: ${message}`), { code });

export const announce = (text: string) => AccessibilityInfo.announceForAccessibility(text);
