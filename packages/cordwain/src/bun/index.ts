/**
 * Bun plugin for Cordwain (`Bun.build` and Bun runtime plugin).
 * Carries files to the Rust WebAssembly compiler and emits deterministic CSS.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname } from "node:path";
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics, resolveRuntimeModule } from "../compiler/session";

export interface BunOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly outfile?: string;
  readonly tokens?: boolean;
  readonly dev?: boolean;
  readonly onCss?: (css: string) => void;
  readonly wasmPath?: string;
}

interface BunPluginBuilder {
  onResolve(
    options: { readonly filter: RegExp },
    cb: (args: { readonly path: string }) => { readonly path: string } | undefined,
  ): void;
  onLoad(
    options: { readonly filter: RegExp },
    cb: (args: { readonly path: string }) => { readonly contents: string; readonly loader: string } | undefined,
  ): void;
  onEnd?: (cb: () => void) => void;
}

const HELPERS = "virtual:cordwain/helpers";
const INSERT = "virtual:cordwain/insert";

function loaderFor(file: string): string {
  const ext = extname(file).toLowerCase();
  if (ext === ".tsx") return "tsx";
  if (ext === ".ts" || ext === ".mts" || ext === ".cts") return "ts";
  if (ext === ".jsx") return "jsx";
  return "js";
}

export interface CordwainBunPlugin {
  readonly name: string;
  readonly session: CompilerSession;
  emitCss(): string;
  setup(build: BunPluginBuilder): void;
}

export function cordwain(options: BunOptions = {}): CordwainBunPlugin {
  const session = new CompilerSession({
    config: options.config,
    configFile: options.configFile,
    sources: options.sources,
    tokens: options.tokens ?? true,
    sourceAttributes: options.dev ?? false,
    helpersImport: HELPERS,
    insertImport: INSERT,
    wasmPath: options.wasmPath,
  });

  const emitCss = (): string => {
    const css = session.stylesheet();
    options.onCss?.(css);
    if (options.outfile) {
      mkdirSync(dirname(options.outfile), { recursive: true });
      writeFileSync(options.outfile, css);
    }
    return css;
  };

  return {
    name: "cordwain-bun",
    session,
    emitCss,
    setup(build: BunPluginBuilder) {
      build.onResolve({ filter: /^virtual:cordwain\/(helpers|insert)$/ }, (args) => {
        if (args.path === HELPERS) return { path: resolveRuntimeModule("helpers") };
        if (args.path === INSERT) return { path: resolveRuntimeModule("insert") };
        return undefined;
      });

      build.onLoad({ filter: /\.[mc]?[jt]sx?$/ }, (args) => {
        if (args.path.includes("/node_modules/")) return undefined;
        const source = readFileSync(args.path, "utf8");
        const out = session.transform(source, args.path, { dev: options.dev ?? false, emitMap: false });
        if (!out) return undefined;
        if (out.result.problems.length) {
          throw new Error(
            `Cordwain could not compile styles in ${args.path}.\n\n${formatDiagnostics(args.path, source, out.result.problems)}`,
          );
        }
        return {
          contents: out.result.code ?? source,
          loader: loaderFor(args.path),
        };
      });

      build.onEnd?.(() => {
        emitCss();
      });
    },
  };
}

export default cordwain;
