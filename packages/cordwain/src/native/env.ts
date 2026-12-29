/**
 * Single-subscription reactive environment store for React Native & phone hosts.
 * Each component subscribes ONCE with its exact compile-time bitmask (`deps`),
 * so changing an unrelated trait (e.g. orientation on a color-only view) triggers 0 renders.
 */
import { createContext, useContext, useSyncExternalStore } from "react";
import { defaultConfig, type Config } from "../style/config";

export const DEP_THEME = 1 << 0;
export const DEP_SCHEME = 1 << 1;
export const DEP_SIZE = 1 << 2;
export const DEP_ORIENTATION = 1 << 3;
export const DEP_TEXT_SIZE = 1 << 4;
export const DEP_RTL = 1 << 5;
export const DEP_REDUCED = 1 << 6;
export const DEP_CONTRAST = 1 << 7;
export const DEP_TOUCH = 1 << 8;
export const DEP_CONTAINER = 1 << 9;
export const DEP_GROUP = 1 << 10;
export const DEP_PEER = 1 << 11;
export const DEP_STATE = 1 << 12;

export type NativePlatform = "ios" | "android" | "native";

export interface NativeEnv {
  readonly platform: NativePlatform;
  readonly theme: string;
  readonly scheme: "light" | "dark";
  readonly width: number;
  readonly height: number;
  readonly orientation: "portrait" | "landscape";
  readonly fontScale: number;
  readonly rtl: boolean;
  readonly reducedMotion: boolean;
  readonly highContrast: boolean;
  readonly touch: boolean;
  readonly config: Config;
  readonly customTokens?: Readonly<Record<string, string>>;
  readonly containerWidth?: number;
  readonly groups?: Readonly<Record<string, GroupState>>;
  readonly peers?: Readonly<Record<string, PeerState>>;
}

export interface GroupState {
  readonly hover: boolean;
  readonly focus: boolean;
}

export interface PeerState {
  readonly hover: boolean;
  readonly focus: boolean;
  readonly checked: boolean;
}

export interface HostThemeDriver {
  /** Updates the active root theme natively without triggering JS style re-renders. */
  setRootTheme(themeName: string, scheme: "light" | "dark"): void;
  /** True when the host engine directly updates styled views without React re-renders. */
  readonly zeroRenderThemeSwitch: boolean;
}

export interface ThemeContextValue {
  readonly theme: string;
  readonly scheme: "light" | "dark";
  readonly customTokens?: Readonly<Record<string, string>>;
  readonly depth: number;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);
export const ContainerWidthContext = createContext<number | undefined>(undefined);
export const GroupContext = createContext<Readonly<Record<string, GroupState>>>({});
export const PeerContext = createContext<Readonly<Record<string, PeerState>>>({});

type Listener = () => void;

class NativeEnvStore {
  private env: NativeEnv = Object.freeze({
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
  });

  /** Per-bit monotonic versions (bits 0..12). */
  private readonly versions = new Int32Array(13);
  private readonly listeners = new Map<number, Set<Listener>>();
  private readonly themePickListeners = new Set<Listener>();
  private hostDriver: HostThemeDriver | null = null;
  private rnConnected = false;

  getSnapshot(): NativeEnv {
    return this.env;
  }

  getHostDriver(): HostThemeDriver | null {
    return this.hostDriver;
  }

  setHostDriver(driver: HostThemeDriver | null): void {
    this.hostDriver = driver;
  }

  /** Computes a compact string signature covering ONLY the bits in `mask`. */
  signatureFor(mask: number): string {
    if (mask === 0) return "0";
    let sig = "";
    for (let bit = 0; bit < 13; bit++) {
      if ((mask & (1 << bit)) !== 0) {
        sig += `${bit}:${this.versions[bit]};`;
      }
    }
    return sig;
  }

  subscribeMask(mask: number, listener: Listener): () => void {
    if (mask === 0) return () => undefined;
    let set = this.listeners.get(mask);
    if (!set) {
      set = new Set();
      this.listeners.set(mask, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) this.listeners.delete(mask);
    };
  }

  subscribeThemeName(listener: Listener): () => void {
    this.themePickListeners.add(listener);
    return () => {
      this.themePickListeners.delete(listener);
    };
  }

  update(patch: Partial<Omit<NativeEnv, "orientation">> & { readonly orientation?: "portrait" | "landscape" }): number {
    const prev = this.env;
    const width = patch.width ?? prev.width;
    const height = patch.height ?? prev.height;
    const orientation = patch.orientation ?? (width > height ? "landscape" : "portrait");
    const config = patch.config ?? prev.config;
    const theme = patch.theme ?? prev.theme;
    const resolvedScheme: "light" | "dark" =
      patch.scheme ??
      (theme === "dark"
        ? "dark"
        : theme === "light"
          ? "light"
          : (config.themes?.[theme]?.scheme ?? prev.scheme));

    const next: NativeEnv = Object.freeze({
      platform: patch.platform ?? prev.platform,
      theme,
      scheme: resolvedScheme,
      width,
      height,
      orientation,
      fontScale: patch.fontScale ?? prev.fontScale,
      rtl: patch.rtl ?? prev.rtl,
      reducedMotion: patch.reducedMotion ?? prev.reducedMotion,
      highContrast: patch.highContrast ?? prev.highContrast,
      touch: patch.touch ?? prev.touch,
      config,
      ...(patch.customTokens !== undefined
        ? { customTokens: patch.customTokens }
        : prev.customTokens !== undefined
          ? { customTokens: prev.customTokens }
          : {}),
    });

    let changed = 0;
    if (next.theme !== prev.theme || next.config !== prev.config || next.customTokens !== prev.customTokens) {
      changed |= DEP_THEME;
    }
    if (next.scheme !== prev.scheme) changed |= DEP_SCHEME;
    if (next.width !== prev.width || next.height !== prev.height) changed |= DEP_SIZE;
    if (next.orientation !== prev.orientation) changed |= DEP_ORIENTATION;
    if (next.fontScale !== prev.fontScale) changed |= DEP_TEXT_SIZE;
    if (next.rtl !== prev.rtl) changed |= DEP_RTL;
    if (next.reducedMotion !== prev.reducedMotion) changed |= DEP_REDUCED;
    if (next.highContrast !== prev.highContrast) changed |= DEP_CONTRAST;
    if (next.touch !== prev.touch) changed |= DEP_TOUCH;

    if (changed === 0 && next.platform === prev.platform) return 0;
    this.env = next;

    // If ONLY theme/scheme changed and a zero-render host driver is attached,
    // delegate directly to native host code without waking JS style subscribers!
    const themeOnly = (changed & ~(DEP_THEME | DEP_SCHEME)) === 0;
    if (themeOnly && this.hostDriver?.zeroRenderThemeSwitch) {
      this.hostDriver.setRootTheme(next.theme, next.scheme);
      for (const l of this.themePickListeners) l();
      return changed;
    }

    if ((changed & (DEP_THEME | DEP_SCHEME)) !== 0 && this.hostDriver) {
      this.hostDriver.setRootTheme(next.theme, next.scheme);
    }

    for (let bit = 0; bit < 13; bit++) {
      if ((changed & (1 << bit)) !== 0) {
        this.versions[bit] = (this.versions[bit]! + 1) | 0;
      }
    }

    // Notify ONLY subscribers whose mask overlaps `changed`.
    const toNotify = new Set<Listener>();
    for (const [mask, set] of this.listeners) {
      if ((mask & changed) !== 0) {
        for (const fn of set) toNotify.add(fn);
      }
    }
    for (const fn of toNotify) fn();
    if ((changed & (DEP_THEME | DEP_SCHEME)) !== 0) {
      for (const l of this.themePickListeners) l();
    }
    return changed;
  }

  /** Connects React Native's live system listeners (`Appearance`, `Dimensions`, `I18nManager`, `AccessibilityInfo`). */
  connectReactNative(rn: ReactNativeEnvBindings): () => void {
    if (this.rnConnected) return () => undefined;
    this.rnConnected = true;
    const cleanups: (() => void)[] = [];

    const os = rn.Platform?.OS;
    const platform: NativePlatform = os === "android" ? "android" : os === "ios" ? "ios" : "native";
    const win = rn.Dimensions?.get("window");
    const scheme = rn.Appearance?.getColorScheme?.() === "dark" ? "dark" : "light";
    const fontScale = rn.PixelRatio?.getFontScale?.() ?? win?.fontScale ?? 1;
    const rtl = Boolean(rn.I18nManager?.isRTL);

    this.update({
      platform,
      scheme,
      ...(win ? { width: win.width, height: win.height } : {}),
      fontScale,
      rtl,
    });

    if (rn.Appearance?.addChangeListener) {
      const sub = rn.Appearance.addChangeListener(({ colorScheme }) => {
        if (this.env.theme === "system") {
          this.update({ scheme: colorScheme === "dark" ? "dark" : "light" });
        }
      });
      cleanups.push(() => sub.remove());
    }
    if (rn.Dimensions?.addEventListener) {
      const sub = rn.Dimensions.addEventListener("change", ({ window }) => {
        this.update({ width: window.width, height: window.height, fontScale: window.fontScale ?? this.env.fontScale });
      });
      cleanups.push(() => sub.remove());
    }
    if (rn.AccessibilityInfo) {
      void rn.AccessibilityInfo.isReduceMotionEnabled?.().then((v) => {
        this.update({ reducedMotion: Boolean(v) });
      });
      const sub = rn.AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => {
        this.update({ reducedMotion: Boolean(v) });
      });
      if (sub) cleanups.push(() => sub.remove());
    }

    return () => {
      this.rnConnected = false;
      for (const fn of cleanups) fn();
    };
  }

  resetForTests(): void {
    this.hostDriver = null;
    this.rnConnected = false;
    this.versions.fill(0);
    this.env = Object.freeze({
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
    });
  }
}

export interface ReactNativeEnvBindings {
  readonly Platform?: { readonly OS?: string };
  readonly Appearance?: {
    getColorScheme?(): string | null | undefined;
    addChangeListener?(cb: (e: { readonly colorScheme?: string | null }) => void): { remove(): void };
  };
  readonly Dimensions?: {
    get(dim: "window" | "screen"): { readonly width: number; readonly height: number; readonly fontScale?: number };
    addEventListener?(
      event: "change",
      cb: (e: { readonly window: { readonly width: number; readonly height: number; readonly fontScale?: number } }) => void,
    ): { remove(): void };
  };
  readonly PixelRatio?: {
    getFontScale?(): number;
  };
  readonly I18nManager?: {
    readonly isRTL?: boolean;
  };
  readonly AccessibilityInfo?: {
    isReduceMotionEnabled?(): Promise<boolean>;
    addEventListener?(event: "reduceMotionChanged", cb: (enabled: boolean) => void): { remove(): void };
  };
}

export const nativeEnvStore = new NativeEnvStore();

/** Reads the current environment snapshot without subscribing (used outside components). */
export function getNativeEnv(): NativeEnv {
  return nativeEnvStore.getSnapshot();
}

/** Updates one or more native environment traits (for RN bindings, host events, or tests). */
export function updateNativeEnv(
  patch: Partial<Omit<NativeEnv, "orientation">> & { readonly orientation?: "portrait" | "landscape" },
): number {
  return nativeEnvStore.update(patch);
}

/** Connects React Native system trait listeners once. */
export function connectReactNative(rn: ReactNativeEnvBindings): () => void {
  return nativeEnvStore.connectReactNative(rn);
}

/**
 * Single subscription hook hoisted once per component by the native compiler.
 * `depsMask` is a compile-time constant bitmask of traits this component actually reads.
 */
export function useEnv(depsMask: number): NativeEnv {
  const globalMask = depsMask & ~(DEP_CONTAINER | DEP_GROUP | DEP_PEER | DEP_STATE);

  useSyncExternalStore(
    (cb) => nativeEnvStore.subscribeMask(globalMask, cb),
    () => nativeEnvStore.signatureFor(globalMask),
    () => "0",
  );

  const base = nativeEnvStore.getSnapshot();
  // Safe conditional context reads: `depsMask` is a compile-time constant per component.
  const nestedTheme = (depsMask & (DEP_THEME | DEP_SCHEME)) !== 0 ? useContext(ThemeContext) : null;
  const containerWidth = (depsMask & DEP_CONTAINER) !== 0 ? useContext(ContainerWidthContext) : undefined;
  const groups = (depsMask & DEP_GROUP) !== 0 ? useContext(GroupContext) : undefined;
  const peers = (depsMask & DEP_PEER) !== 0 ? useContext(PeerContext) : undefined;

  if (!nestedTheme && containerWidth === undefined && !groups && !peers) {
    return base;
  }

  return {
    ...base,
    ...(nestedTheme
      ? {
          theme: nestedTheme.theme,
          scheme: nestedTheme.scheme,
          customTokens: nestedTheme.customTokens
            ? { ...(base.customTokens ?? {}), ...nestedTheme.customTokens }
            : base.customTokens,
        }
      : {}),
    ...(containerWidth !== undefined ? { containerWidth } : {}),
    ...(groups ? { groups } : {}),
    ...(peers ? { peers } : {}),
  };
}
