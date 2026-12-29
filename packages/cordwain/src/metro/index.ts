/**
 * Metro adapter interface for Cordwain.
 * Designed around `CompilerSession` so Metro's transform cache key automatically includes
 * the config hash and every read constant file hash (preventing stale cache hits on config/constant edits).
 * Step 2 connects the `native` / `host` back end and Metro transformer hook.
 */
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics } from "../compiler/session";

export interface MetroOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly target?: "web" | "native" | "host";
  readonly sources?: readonly string[];
  readonly wasmPath?: string;
}

export interface MetroTransformResult {
  readonly code: string;
  readonly map?: unknown;
  readonly dependencies: readonly string[];
  readonly cacheKey: string;
}

export interface MetroAdapter {
  readonly target: "web" | "native" | "host";
  readonly session: CompilerSession;
  cacheKey(file: string, code: string): string;
  invalidate(file: string): readonly string[];
  transform(code: string, file: string): MetroTransformResult;
}

export function createMetroAdapter(options: MetroOptions = {}): MetroAdapter {
  const target = options.target ?? "native";
  const session = new CompilerSession({
    config: options.config,
    configFile: options.configFile,
    sources: options.sources,
    target: target === "host" ? "native" : target,
    wasmPath: options.wasmPath,
  });

  return {
    target,
    session,
    cacheKey(file: string, code: string): string {
      return session.cacheKey(file, code);
    },
    invalidate(file: string): readonly string[] {
      return session.invalidateFile(file);
    },
    transform(code: string, file: string): MetroTransformResult {
      const out = session.transform(code, file, { dev: false, emitMap: true });
      if (!out) {
        return { code, dependencies: [], cacheKey: session.cacheKey(file, code) };
      }
      if (out.result.problems.length) {
        throw new Error(
          `Cordwain could not compile styles in ${file}.\n\n${formatDiagnostics(file, code, out.result.problems)}`,
        );
      }
      return {
        code: out.result.code ?? code,
        map: out.result.map,
        dependencies: out.watchFiles,
        cacheKey: session.cacheKey(file, code),
      };
    },
  };
}

export function withCordwain<T extends Record<string, unknown>>(metroConfig: T, options: MetroOptions = {}): T & {
  readonly _cordwain: MetroAdapter;
} {
  return {
    ...metroConfig,
    _cordwain: createMetroAdapter(options),
  };
}
