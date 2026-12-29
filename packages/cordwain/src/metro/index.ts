/**
 * Metro adapter interface for Cordwain.
 * Step 2 wires this into Metro's transformer and cache key hook.
 */
import type { Config } from "../style/config";

export interface MetroOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly target?: "web" | "native" | "host";
  readonly sources?: readonly string[];
}

export interface MetroTransformResult {
  readonly code: string;
  readonly map?: unknown;
  readonly dependencies: readonly string[];
}

export interface MetroAdapter {
  readonly target: "web" | "native" | "host";
  cacheKey(file: string, dependencyHashes: Readonly<Record<string, string>>): string;
  transform(code: string, file: string): MetroTransformResult;
}

export function withCordwain<T extends Record<string, unknown>>(metroConfig: T, _options: MetroOptions = {}): T {
  return metroConfig;
}
