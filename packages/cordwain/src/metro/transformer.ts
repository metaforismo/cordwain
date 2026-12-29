/**
 * Metro `babelTransformerPath` implementation for Cordwain.
 * Works with Expo (`@expo/metro-config/babel-transformer`), bare React Native
 * (`@react-native/metro-babel-transformer`), universal web/iOS/Android builds,
 * monorepos, and React Fast Refresh (hook-stable output keeps component state).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics } from "../compiler/session";
import type { CompileTarget } from "../compiler/wasm";

export interface MetroUpstreamTransformer {
  transform(args: MetroTransformArgs): unknown;
  getCacheKey?(): string;
}

export interface MetroTransformOptions {
  readonly dev?: boolean;
  readonly platform?: string | null;
  readonly projectRoot?: string;
  readonly customTransformOptions?: Readonly<Record<string, unknown>>;
  readonly [key: string]: unknown;
}

export interface MetroTransformArgs {
  readonly filename: string;
  readonly src: string;
  readonly options: MetroTransformOptions;
  readonly plugins?: readonly unknown[];
}

export interface MetroTransformerConfig {
  readonly config?: Config;
  readonly configFile?: string;
  readonly target?: CompileTarget;
  readonly sources?: readonly string[];
  readonly wasmPath?: string;
  readonly watchFolders?: readonly string[];
  readonly extraNodeModules?: Readonly<Record<string, string>>;
  readonly upstreamTransformerPath?: string;
  readonly upstreamTransformer?: MetroUpstreamTransformer;
}

let activeConfig: MetroTransformerConfig = {};
let activeSession: CompilerSession | null = null;

/** Configures the Metro transformer (called automatically by `withCordwain`). */
export function configureMetroTransformer(cfg: MetroTransformerConfig): CompilerSession {
  activeConfig = cfg;
  activeSession = new CompilerSession({
    config: cfg.config,
    configFile: cfg.configFile,
    sources: cfg.sources,
    target: cfg.target ?? "native",
    wasmPath: cfg.wasmPath,
    watchFolders: cfg.watchFolders,
    extraNodeModules: cfg.extraNodeModules,
  });
  return activeSession;
}

export function getMetroSession(): CompilerSession {
  if (!activeSession) {
    activeSession = new CompilerSession({
      config: activeConfig.config,
      configFile: activeConfig.configFile,
      sources: activeConfig.sources,
      target: activeConfig.target ?? "native",
      wasmPath: activeConfig.wasmPath,
      watchFolders: activeConfig.watchFolders,
      extraNodeModules: activeConfig.extraNodeModules,
    });
  }
  return activeSession;
}

export function resolvePlatformTarget(
  platform: string | null | undefined,
  configuredTarget?: CompileTarget,
): CompileTarget {
  if (configuredTarget === "host") return "host";
  if (platform === "web") return "web";
  if (platform === "ios") return "ios";
  if (platform === "android") return "android";
  return configuredTarget ?? "native";
}

function loadUpstreamTransformer(projectRoot?: string): MetroUpstreamTransformer | null {
  if (activeConfig.upstreamTransformer) return activeConfig.upstreamTransformer;
  const req = createRequire(projectRoot ? `${projectRoot}/package.json` : import.meta.url);
  const candidates = [
    activeConfig.upstreamTransformerPath,
    process.env.CORDWAIN_METRO_UPSTREAM,
    "@expo/metro-config/babel-transformer",
    "@react-native/metro-babel-transformer",
    "metro-react-native-babel-transformer",
  ];
  for (const cand of candidates) {
    if (!cand) continue;
    try {
      const mod = req(cand) as MetroUpstreamTransformer & { readonly default?: MetroUpstreamTransformer };
      const impl = typeof mod.transform === "function" ? mod : mod.default;
      if (impl && typeof impl.transform === "function") return impl;
    } catch {
      // Try next upstream candidate
    }
  }
  return null;
}

/**
 * Computes Metro's persistent cache key covering:
 * - Cordwain compiler ABI version
 * - Active config hash + `configFile` contents hash
 * - Every read constant file tracked by the active session
 * - Upstream Expo / React Native babel transformer cache key
 */
export function getCacheKey(): string {
  const session = getMetroSession();
  const h = createHash("sha1");
  h.update(`cordwain-metro-v1|abi:${session.wasm.abiVersion()}|cfg:${session.getConfigHash()}`);
  const cfgFile = session.getConfigFile();
  if (cfgFile && existsSync(cfgFile)) {
    h.update(`|cfgFile:${readFileSync(cfgFile, "utf8")}`);
  }
  const upstream = loadUpstreamTransformer();
  if (upstream?.getCacheKey) {
    h.update(`|upstream:${upstream.getCacheKey()}`);
  }
  return h.digest("hex");
}

/** Per-file cache key combining config, target, source, and exact read constant hashes. */
export function getFileCacheKey(filename: string, src: string, platform?: string | null): string {
  const session = getMetroSession();
  const target = resolvePlatformTarget(platform, activeConfig.target);
  return session.cacheKey(filename, src, target);
}

/** Metro transformer entry point (`transform({ filename, src, options, plugins })`). */
export function transform(args: MetroTransformArgs): unknown {
  const session = getMetroSession();
  const customTarget = args.options?.customTransformOptions?.cordwainTarget as CompileTarget | undefined;
  const target = resolvePlatformTarget(args.options?.platform, customTarget ?? activeConfig.target);

  let nextSrc = args.src;
  const out = session.transform(args.src, args.filename, {
    target,
    dev: Boolean(args.options?.dev),
    emitMap: true,
  });
  if (out) {
    if (out.result.problems.length) {
      throw new Error(
        `Cordwain could not compile styles in ${args.filename} (target=${target}).\n\n${formatDiagnostics(args.filename, args.src, out.result.problems)}`,
      );
    }
    if (out.result.code) {
      nextSrc = out.result.code;
    }
  }

  const upstream = loadUpstreamTransformer(args.options?.projectRoot);
  if (upstream) {
    return upstream.transform({ ...args, src: nextSrc });
  }
  return {
    code: nextSrc,
    map: out?.result.map,
    dependencies: out?.watchFiles ?? [],
  };
}

export const transformerPath = fileURLToPath(import.meta.url);
export default { transform, getCacheKey };
