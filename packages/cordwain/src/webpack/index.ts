/**
 * Webpack loader and plugin for Cordwain (also used by Next.js webpack and Turbopack loader rules).
 * Carries source files to the Rust WebAssembly compiler, registers read constant/config dependencies
 * via `this.addDependency`, removes stale rules on rebuild/watch, and emits deterministic CSS.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics, resolveRuntimeModule } from "../compiler/session";

export interface WebpackOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly fileName?: string;
  readonly outputCSS?: string;
  readonly tokens?: boolean;
  readonly dev?: boolean;
  /** True during SSR / React Server Component builds: suppresses client-only DOM CSS injection. */
  readonly isServer?: boolean;
  readonly rsc?: boolean;
  readonly session?: CompilerSession;
  readonly wasmPath?: string;
}

export interface WebpackLoaderContext {
  readonly resourcePath: string;
  readonly sourceMap?: boolean;
  readonly mode?: string;
  readonly target?: string;
  readonly _module?: { readonly layer?: string };
  getOptions?(): WebpackOptions;
  addDependency?(file: string): void;
  callback(err: Error | null, content?: string, map?: unknown): void;
}

interface WebpackTapable<T extends unknown[]> {
  tap(name: string | { readonly name: string; readonly stage?: number }, cb: (...args: T) => void): void;
}

interface WebpackCompilation {
  readonly hooks: {
    readonly processAssets?: WebpackTapable<[Record<string, unknown>]>;
  };
  emitAsset?(name: string, source: { source(): string; size(): number }): void;
  updateAsset?(name: string, source: { source(): string; size(): number }): void;
  getAsset?(name: string): unknown;
}

export interface WebpackCompilerLike {
  readonly options?: {
    readonly mode?: string;
    readonly resolve?: { readonly alias?: Record<string, string | false | string[]> };
  };
  readonly modifiedFiles?: ReadonlySet<string>;
  readonly removedFiles?: ReadonlySet<string>;
  readonly hooks: {
    readonly watchRun?: WebpackTapable<[WebpackCompilerLike]>;
    readonly invalid?: WebpackTapable<[string | null]>;
    readonly thisCompilation?: WebpackTapable<[WebpackCompilation]>;
    readonly emit?: WebpackTapable<[{ readonly assets: Record<string, { source(): string; size(): number }> }]>;
  };
}

const HELPERS = "virtual:cordwain/helpers";
const INSERT = "virtual:cordwain/insert";

const sharedSessions = new Map<string, CompilerSession>();

function sessionForOptions(options: WebpackOptions): CompilerSession {
  if (options.session) return options.session;
  const key = JSON.stringify({
    configFile: options.configFile ?? "",
    prefix: options.config?.prefix ?? "",
    sources: options.sources ?? [],
    tokens: options.tokens ?? true,
    outputCSS: options.outputCSS ?? "",
  });
  let session = sharedSessions.get(key);
  if (!session) {
    session = new CompilerSession({
      config: options.config,
      configFile: options.configFile,
      sources: options.sources,
      tokens: options.tokens ?? true,
      sourceAttributes: options.dev ?? false,
      helpersImport: HELPERS,
      insertImport: INSERT,
      wasmPath: options.wasmPath,
    });
    sharedSessions.set(key, session);
  }
  return session;
}

function hasUseClientDirective(source: string): boolean {
  const head = source.replace(/^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*/, "");
  return /^["']use client["']\s*;?/.test(head);
}

function isServerLayer(ctx: WebpackLoaderContext, options: WebpackOptions, source: string): boolean {
  if (options.rsc === true) return !hasUseClientDirective(source);
  if (options.isServer === true) return true;
  const layer = ctx._module?.layer;
  if (layer && (layer === "rsc" || layer === "sc_server" || layer.includes("server"))) {
    return !hasUseClientDirective(source);
  }
  if (ctx.target && (ctx.target === "node" || ctx.target === "webworker" || ctx.target === "edge-light")) {
    return true;
  }
  return false;
}

/**
 * Webpack and Turbopack loader function.
 * Can be used directly via `{ loader: cordwainLoaderPath, options }` or called in tests.
 * In React Server Components / server builds, never injects client-only DOM CSS runtime (`insert.ts`),
 * so `style()` compiles to pure class names + stateless helpers with zero client code.
 */
export function cordwainLoader(this: WebpackLoaderContext, source: string, inputMap?: unknown): void {
  const options = this.getOptions ? this.getOptions() : {};
  const session = sessionForOptions(options);
  const server = isServerLayer(this, options, source);
  const dev = server ? false : (options.dev ?? this.mode === "development");
  const out = session.transform(source, this.resourcePath, {
    dev,
    emitMap: this.sourceMap !== false,
  });
  if (!out) {
    this.callback(null, source, inputMap);
    return;
  }
  for (const dep of out.watchFiles) {
    this.addDependency?.(dep);
  }
  if (out.result.problems.length) {
    this.callback(
      new Error(
        `Cordwain could not compile styles in ${this.resourcePath}.\n\n${formatDiagnostics(this.resourcePath, source, out.result.problems)}`,
      ),
    );
    return;
  }
  if (options.outputCSS) {
    const css = session.stylesheet();
    mkdirSync(dirname(options.outputCSS), { recursive: true });
    writeFileSync(options.outputCSS, css);
  }
  this.callback(null, out.result.code ?? source, out.result.map ?? inputMap);
}

export const loaderPath = fileURLToPath(import.meta.url);

export function virtualAliases(): Record<string, string> {
  return {
    [HELPERS]: resolveRuntimeModule("helpers"),
    [INSERT]: resolveRuntimeModule("insert"),
  };
}

export class CordwainWebpackPlugin {
  readonly session: CompilerSession;
  readonly fileName: string;

  constructor(readonly options: WebpackOptions = {}) {
    this.session = sessionForOptions(options);
    this.fileName = options.fileName ?? "cordwain.css";
  }

  /** Loader rule ready to push into webpack `module.rules`. */
  loaderRule(): {
    readonly test: RegExp;
    readonly exclude: RegExp;
    readonly use: readonly { readonly loader: string; readonly options: WebpackOptions }[];
  } {
    return {
      test: /\.[mc]?[jt]sx?$/,
      exclude: /node_modules/,
      use: [{ loader: loaderPath, options: { ...this.options, session: this.session } }],
    };
  }

  apply(compiler: WebpackCompilerLike): void {
    // Wire virtual helper/insert module aliases when resolve.alias is available.
    if (compiler.options?.resolve) {
      const aliases = virtualAliases();
      if (compiler.options.resolve.alias) {
        Object.assign(compiler.options.resolve.alias, aliases);
      }
    }

    compiler.hooks.watchRun?.tap("CordwainWebpackPlugin", (comp) => {
      if (comp.removedFiles) {
        for (const f of comp.removedFiles) {
          this.session.removeModule(f);
          this.session.invalidateFile(f);
        }
      }
      if (comp.modifiedFiles) {
        for (const f of comp.modifiedFiles) {
          this.session.invalidateFile(f);
        }
      }
    });

    compiler.hooks.invalid?.tap("CordwainWebpackPlugin", (fileName) => {
      if (fileName) this.session.invalidateFile(fileName);
    });

    const makeSource = (css: string) => ({
      source: () => css,
      size: () => new TextEncoder().encode(css).length,
    });

    if (compiler.hooks.thisCompilation) {
      compiler.hooks.thisCompilation.tap("CordwainWebpackPlugin", (compilation) => {
        compilation.hooks.processAssets?.tap(
          { name: "CordwainWebpackPlugin", stage: 1000 },
          () => {
            const css = this.session.stylesheet();
            const src = makeSource(css);
            if (compilation.getAsset?.(this.fileName)) {
              compilation.updateAsset?.(this.fileName, src);
            } else {
              compilation.emitAsset?.(this.fileName, src);
            }
          },
        );
      });
    } else if (compiler.hooks.emit) {
      compiler.hooks.emit.tap("CordwainWebpackPlugin", (compilation) => {
        compilation.assets[this.fileName] = makeSource(this.session.stylesheet());
      });
    }
  }
}

export default cordwainLoader;
