/**
 * Themes on phones:
 * - Zero React re-renders when a native host theme driver handles switching (Welt host).
 * - Minimal re-renders on standard React Native (only components subscribed to DEP_THEME | DEP_SCHEME).
 * - Nested `<Theme>` to arbitrary depth, inheriting parent theme/scheme/tokens.
 */
import { createElement, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  nativeEnvStore,
  ThemeContext,
  type HostThemeDriver,
  type ThemeContextValue,
} from "./env";
import type { Config } from "../style/config";

export type NativeThemeDefinition = Config["themes"][string];

export interface NativeThemeProps {
  /** Theme name ("light", "dark", "system", or a named theme registered in config). */
  readonly name: string;
  /** Optional explicit scheme override ("light" | "dark"). */
  readonly scheme?: "light" | "dark";
  /** Optional ad-hoc token overrides for this subtree (e.g. `{ accent: "#8B1E3F" }`). */
  readonly tokens?: Readonly<Record<string, string>>;
  /** Optional host subtree view wrapper tag/component (passes `themeId` to Welt host). */
  readonly as?: (props: { readonly themeId: number; readonly children?: ReactNode }) => ReactNode;
  readonly children?: ReactNode;
}

const themeIdRegistry = new Map<string, number>([
  ["light", 0],
  ["dark", 1],
]);

/** Registers named themes onto the active native config and assigns deterministic host theme IDs. */
export function registerThemes(themes: Readonly<Record<string, NativeThemeDefinition>>, baseConfig?: Config): void {
  const env = nativeEnvStore.getSnapshot();
  const prevCfg = baseConfig ?? env.config;
  const mergedThemes = { ...(prevCfg.themes ?? {}), ...themes };
  let nextId = 2;
  themeIdRegistry.clear();
  themeIdRegistry.set("light", 0);
  themeIdRegistry.set("dark", 1);
  for (const name of Object.keys(mergedThemes)) {
    themeIdRegistry.set(name, nextId++);
  }
  nativeEnvStore.update({
    config: { ...prevCfg, themes: mergedThemes },
  });
}

export function getThemeId(name: string, scheme: "light" | "dark" = "light"): number {
  if (name === "system") return scheme === "dark" ? 1 : 0;
  return themeIdRegistry.get(name) ?? (scheme === "dark" ? 1 : 0);
}

/** Attaches a native host theme driver (e.g. Welt host) for zero-render theme switching. */
export function setHostThemeDriver(driver: HostThemeDriver | null): void {
  nativeEnvStore.setHostDriver(driver);
}

/**
 * Switches the root theme on phones.
 * - With a zero-render host driver: updates the host natively -> 0 React renders for styled views.
 * - On React Native: notifies only components whose compiled `deps` include `DEP_THEME | DEP_SCHEME` (1 render each).
 */
export function setTheme(name: string, options?: { readonly scheme?: "light" | "dark" }): void {
  const env = nativeEnvStore.getSnapshot();
  let scheme: "light" | "dark";
  if (options?.scheme) {
    scheme = options.scheme;
  } else if (name === "dark") {
    scheme = "dark";
  } else if (name === "light") {
    scheme = "light";
  } else if (name === "system") {
    scheme = env.scheme;
  } else {
    scheme = env.config.themes?.[name]?.scheme ?? env.scheme;
  }
  nativeEnvStore.update({ theme: name, scheme });
}

/** Subscribes to the active theme name (for theme pickers / settings screens). */
export function useTheme(): string {
  const nested = useContext(ThemeContext);
  const rootTheme = useSyncExternalStore(
    (cb) => nativeEnvStore.subscribeThemeName(cb),
    () => nativeEnvStore.getSnapshot().theme,
    () => "system",
  );
  return nested ? nested.theme : rootTheme;
}

/** Nested theme boundary for React Native and phone hosts. Nests to any depth. */
export function Theme({ name, scheme, tokens, as, children }: NativeThemeProps): ReactNode {
  const parent = useContext(ThemeContext);
  const rootEnv = nativeEnvStore.getSnapshot();

  const resolvedScheme: "light" | "dark" = useMemo(() => {
    if (scheme) return scheme;
    if (name === "dark") return "dark";
    if (name === "light") return "light";
    if (name === "system") return parent?.scheme ?? rootEnv.scheme;
    return rootEnv.config.themes?.[name]?.scheme ?? parent?.scheme ?? rootEnv.scheme;
  }, [name, scheme, parent?.scheme, rootEnv.config.themes, rootEnv.scheme]);

  const value: ThemeContextValue = useMemo(() => {
    const mergedTokens =
      parent?.customTokens || tokens
        ? Object.freeze({ ...(parent?.customTokens ?? {}), ...(tokens ?? {}) })
        : undefined;
    return Object.freeze({
      theme: name,
      scheme: resolvedScheme,
      ...(mergedTokens ? { customTokens: mergedTokens } : {}),
      depth: (parent?.depth ?? 0) + 1,
    });
  }, [name, resolvedScheme, parent?.customTokens, parent?.depth, tokens]);

  const content = as ? as({ themeId: getThemeId(name, resolvedScheme), children }) : children;
  return createElement(ThemeContext.Provider, { value }, content);
}
