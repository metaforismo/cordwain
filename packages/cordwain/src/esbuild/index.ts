/**
 * esbuild plugin for Cordwain. Carries files to the Rust WebAssembly compiler,
 * registers config and constant dependencies in watchFiles, and writes deterministic CSS.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics, resolveRuntimeModule } from "../compiler/session";

export interface EsbuildOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly outfile?: string;
  readonly tokens?: boolean;
  readonly dev?: boolean;
  readonly onCss?: (css: string) => void;
  readonly session?: CompilerSession;
  readonly wasmPath?: string;
}

interface EsbuildBuild {
  readonly initialOptions: { readonly outfile?: string; readonly outdir?: string };
  onResolve(
    options: { readonly filter: RegExp },
    cb: (args: { readonly path: string }) => { readonly path: string } | undefined,
  ): void;
  onLoad(
    options: { readonly filter: RegExp },
    cb: (args: { readonly path: string }) => {
      readonly contents?: string;
      readonly loader?: string;
      readonly watchFiles?: string[];
      readonly errors?: { readonly text: string; readonly location?: { readonly file: string; readonly line: number; readonly column: number } }[];
    } | null | undefined,
  ): void;
  onEnd(cb: (result: { readonly errors: readonly unknown[] }) => void): void;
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

export interface CordwainEsbuildPlugin {
  readonly name: string;
  setup(build: EsbuildBuild): void;
}

const sessions = new WeakMap<CordwainEsbuildPlugin, CompilerSession>();

export function sessionOf(plugin: CordwainEsbuildPlugin): CompilerSession | undefined {
  return sessions.get(plugin);
}

export function cordwain(options: EsbuildOptions = {}): CordwainEsbuildPlugin {
  const session =
    options.session ??
    new CompilerSession({
      config: options.config,
      configFile: options.configFile,
      sources: options.sources,
      tokens: options.tokens ?? true,
      sourceAttributes: options.dev ?? false,
      helpersImport: HELPERS,
      insertImport: INSERT,
      wasmPath: options.wasmPath,
    });

  const plugin: CordwainEsbuildPlugin = {
    name: "cordwain-esbuild",
    setup(build: EsbuildBuild) {
      build.onResolve({ filter: /^virtual:cordwain\/(helpers|insert)$/ }, (args) => {
        if (args.path === HELPERS) return { path: resolveRuntimeModule("helpers") };
        if (args.path === INSERT) return { path: resolveRuntimeModule("insert") };
        return undefined;
      });

      build.onLoad({ filter: /\.[mc]?[jt]sx?$/ }, (args) => {
        if (args.path.includes("/node_modules/")) return null;
        const source = readFileSync(args.path, "utf8");
        const out = session.transform(source, args.path, { dev: options.dev ?? false, emitMap: false });
        if (!out) return null;
        if (out.result.problems.length) {
          return {
            errors: out.result.problems.map((p) => ({
              text: `[${p.code}] ${p.message}\n${formatDiagnostics(args.path, source, [p])}`,
              location: { file: args.path, line: p.line, column: Math.max(0, p.column - 1) },
            })),
            watchFiles: [args.path, ...out.watchFiles],
          };
        }
        return {
          contents: out.result.code ?? source,
          loader: loaderFor(args.path),
          watchFiles: [args.path, ...out.watchFiles],
        };
      });

      build.onEnd((result) => {
        if (result.errors.length) return;
        const css = session.stylesheet();
        options.onCss?.(css);
        const target =
          options.outfile ??
          (build.initialOptions.outfile
            ? build.initialOptions.outfile.replace(/\.[^.]+$/, ".css")
            : build.initialOptions.outdir
              ? resolve(build.initialOptions.outdir, "cordwain.css")
              : undefined);
        if (target) {
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, css);
        }
      });
    },
  };
  sessions.set(plugin, session);
  return plugin;
}

export default cordwain;
