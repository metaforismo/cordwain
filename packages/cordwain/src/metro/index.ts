/**
 * Metro plugin for Cordwain:
 * - Correct cache key holding config, configFile, target, and exact read constant hashes.
 * - React Fast Refresh keeps component state (zero hooks for static styles, constant single hook for reactive styles).
 * - Supports Expo projects, bare React Native projects, and monorepos (`watchFolders`, `nodeModulesPaths`, `extraNodeModules`).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics } from "../compiler/session";
import type { CompileTarget } from "../compiler/wasm";
import {
  configureMetroTransformer,
  getCacheKey,
  getFileCacheKey,
  resolvePlatformTarget,
  transform as metroTransform,
  transformerPath,
  type MetroTransformArgs,
  type MetroUpstreamTransformer,
} from "./transformer";

export interface MetroOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly target?: CompileTarget;
  readonly sources?: readonly string[];
  readonly wasmPath?: string;
  /** Monorepo root or additional watched folders containing workspace packages. */
  readonly watchFolders?: readonly string[];
  /** Explicit monorepo package name -> directory mapping (merged with `resolver.extraNodeModules`). */
  readonly extraNodeModules?: Readonly<Record<string, string>>;
  /** Optional custom upstream Babel transformer (for Expo / bare RN / custom setups). */
  readonly upstreamTransformerPath?: string;
  readonly upstreamTransformer?: MetroUpstreamTransformer;
  /** Project root directory (auto-used to locate monorepo root when `monorepo` is enabled). */
  readonly projectRoot?: string;
  readonly monorepo?: boolean;
}

export interface MetroTransformResult {
  readonly code: string;
  readonly map?: unknown;
  readonly dependencies: readonly string[];
  readonly cacheKey: string;
  readonly target: CompileTarget;
}

export interface MetroAdapter {
  readonly target: CompileTarget;
  readonly session: CompilerSession;
  readonly projectKind: "expo" | "bare";
  cacheKey(file: string, code: string, platform?: string | null): string;
  invalidate(file: string): readonly string[];
  updateConfig(config: Config): readonly string[];
  transform(code: string, file: string, options?: { readonly platform?: string | null; readonly dev?: boolean }): MetroTransformResult;
}

export interface MetroConfigLike {
  readonly projectRoot?: string;
  readonly watchFolders?: readonly string[];
  readonly cacheVersion?: string;
  readonly transformer?: {
    readonly babelTransformerPath?: string;
    readonly getTransformOptions?: (...args: unknown[]) => unknown;
    readonly [key: string]: unknown;
  };
  readonly resolver?: {
    readonly unstable_enablePackageExports?: boolean;
    readonly nodeModulesPaths?: readonly string[];
    readonly extraNodeModules?: Readonly<Record<string, string>>;
    readonly sourceExts?: readonly string[];
    readonly [key: string]: unknown;
  };
  readonly [key: string]: unknown;
}

function detectWorkspaceRoot(startDir: string | undefined): string | null {
  if (!startDir) return null;
  let dir = resolve(startDir);
  for (let i = 0; i < 6; i++) {
    const pkgPath = join(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { readonly workspaces?: unknown };
        if (pkg.workspaces) return dir;
      } catch {
        // ignore
      }
    }
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function detectProjectKind(metroConfig: MetroConfigLike): "expo" | "bare" {
  const bt = metroConfig.transformer?.babelTransformerPath ?? "";
  if (bt.includes("expo")) return "expo";
  const root = metroConfig.projectRoot;
  if (root) {
    const pkgPath = join(root, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
          readonly dependencies?: Record<string, string>;
          readonly devDependencies?: Record<string, string>;
        };
        if (pkg.dependencies?.expo || pkg.devDependencies?.expo) return "expo";
      } catch {
        // ignore
      }
    }
  }
  return "bare";
}

export function createMetroAdapter(options: MetroOptions = {}): MetroAdapter {
  const target = options.target ?? "native";
  const session = new CompilerSession({
    config: options.config,
    configFile: options.configFile,
    sources: options.sources,
    target,
    wasmPath: options.wasmPath,
    watchFolders: options.watchFolders,
    extraNodeModules: options.extraNodeModules,
  });

  return {
    target,
    session,
    projectKind: options.upstreamTransformerPath?.includes("expo") ? "expo" : "bare",
    cacheKey(file: string, code: string, platform?: string | null): string {
      const effTarget = resolvePlatformTarget(platform, target);
      return session.cacheKey(file, code, effTarget);
    },
    invalidate(file: string): readonly string[] {
      return session.invalidateFile(file);
    },
    updateConfig(next: Config): readonly string[] {
      return session.updateConfig(next);
    },
    transform(
      code: string,
      file: string,
      opts: { readonly platform?: string | null; readonly dev?: boolean } = {},
    ): MetroTransformResult {
      const effTarget = resolvePlatformTarget(opts.platform, target);
      const out = session.transform(code, file, {
        target: effTarget,
        dev: opts.dev ?? false,
        emitMap: true,
      });
      if (!out) {
        return {
          code,
          dependencies: [],
          cacheKey: session.cacheKey(file, code, effTarget),
          target: effTarget,
        };
      }
      if (out.result.problems.length) {
        throw new Error(
          `Cordwain could not compile styles in ${file} (target=${effTarget}).\n\n${formatDiagnostics(file, code, out.result.problems)}`,
        );
      }
      return {
        code: out.result.code ?? code,
        map: out.result.map,
        dependencies: out.watchFiles,
        cacheKey: session.cacheKey(file, code, effTarget),
        target: effTarget,
      };
    },
  };
}

/**
 * Wraps an Expo (`getDefaultConfig(__dirname)`) or bare React Native (`@react-native/metro-config`)
 * Metro configuration with Cordwain's Rust/WASM compiler transformer, exact cache keys, and monorepo support.
 */
export function withCordwain<T extends MetroConfigLike>(
  metroConfig: T,
  options: MetroOptions = {},
): T & {
  readonly watchFolders: readonly string[];
  readonly cacheVersion: string;
  readonly transformer: NonNullable<T["transformer"]> & { readonly babelTransformerPath: string };
  readonly resolver: NonNullable<T["resolver"]> & { readonly unstable_enablePackageExports: true };
  readonly _cordwain: MetroAdapter;
} {
  const projectKind = detectProjectKind(metroConfig);
  const projectRoot = options.projectRoot ?? metroConfig.projectRoot;
  const workspaceRoot = options.monorepo !== false ? detectWorkspaceRoot(projectRoot) : null;

  const watchFolders = [
    ...new Set([
      ...(metroConfig.watchFolders ?? []),
      ...(options.watchFolders ?? []),
      ...(workspaceRoot ? [workspaceRoot] : []),
    ]),
  ];

  const extraNodeModules: Record<string, string> = {
    ...(metroConfig.resolver?.extraNodeModules ?? {}),
    ...(options.extraNodeModules ?? {}),
  };

  const nodeModulesPaths = [
    ...new Set([
      ...(metroConfig.resolver?.nodeModulesPaths ?? []),
      ...(projectRoot ? [join(projectRoot, "node_modules")] : []),
      ...(workspaceRoot ? [join(workspaceRoot, "node_modules")] : []),
    ]),
  ];

  const upstreamTransformerPath =
    options.upstreamTransformerPath ?? metroConfig.transformer?.babelTransformerPath;

  const session = configureMetroTransformer({
    config: options.config,
    configFile: options.configFile,
    target: options.target ?? "native",
    sources: options.sources,
    wasmPath: options.wasmPath,
    watchFolders,
    extraNodeModules,
    upstreamTransformerPath,
    upstreamTransformer: options.upstreamTransformer,
  });

  const adapter: MetroAdapter = {
    target: options.target ?? "native",
    session,
    projectKind,
    cacheKey(file: string, code: string, platform?: string | null): string {
      const effTarget = resolvePlatformTarget(platform, options.target ?? "native");
      return session.cacheKey(file, code, effTarget);
    },
    invalidate(file: string): readonly string[] {
      return session.invalidateFile(file);
    },
    updateConfig(next: Config): readonly string[] {
      return session.updateConfig(next);
    },
    transform(
      code: string,
      file: string,
      opts: { readonly platform?: string | null; readonly dev?: boolean } = {},
    ): MetroTransformResult {
      const effTarget = resolvePlatformTarget(opts.platform, options.target ?? "native");
      const out = session.transform(code, file, {
        target: effTarget,
        dev: opts.dev ?? false,
        emitMap: true,
      });
      if (!out) {
        return {
          code,
          dependencies: [],
          cacheKey: session.cacheKey(file, code, effTarget),
          target: effTarget,
        };
      }
      if (out.result.problems.length) {
        throw new Error(
          `Cordwain could not compile styles in ${file} (target=${effTarget}).\n\n${formatDiagnostics(file, code, out.result.problems)}`,
        );
      }
      return {
        code: out.result.code ?? code,
        map: out.result.map,
        dependencies: out.watchFiles,
        cacheKey: session.cacheKey(file, code, effTarget),
        target: effTarget,
      };
    },
  };

  const cacheVersion = createHash("sha1")
    .update(`${metroConfig.cacheVersion ?? "1"}|${getCacheKey()}`)
    .digest("hex")
    .slice(0, 16);

  return {
    ...metroConfig,
    watchFolders,
    cacheVersion,
    transformer: {
      ...(metroConfig.transformer ?? {}),
      babelTransformerPath: transformerPath,
    } as NonNullable<T["transformer"]> & { readonly babelTransformerPath: string },
    resolver: {
      ...(metroConfig.resolver ?? {}),
      unstable_enablePackageExports: true,
      ...(nodeModulesPaths.length ? { nodeModulesPaths } : {}),
      ...(Object.keys(extraNodeModules).length ? { extraNodeModules } : {}),
    } as NonNullable<T["resolver"]> & { readonly unstable_enablePackageExports: true },
    _cordwain: adapter,
  };
}

export {
  configureMetroTransformer,
  getCacheKey,
  getFileCacheKey,
  metroTransform,
  resolvePlatformTarget,
  transformerPath,
  type MetroTransformArgs,
  type MetroUpstreamTransformer,
};
export default withCordwain;
