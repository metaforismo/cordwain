/**
 * Rollup plugin for Cordwain. Carries source files to the Rust WebAssembly compiler,
 * tracks read constants and config files for incremental watch rebuilds, and emits deterministic CSS.
 */
import type { Config } from "../style/config";
import { CompilerSession, formatDiagnostics, resolveRuntimeModule } from "../compiler/session";

export interface RollupOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly fileName?: string;
  readonly tokens?: boolean;
  readonly wasmPath?: string;
}

const HELPERS = "virtual:cordwain/helpers";
const INSERT = "virtual:cordwain/insert";

export interface CordwainRollupPlugin {
  readonly name: string;
  readonly api: { readonly session: CompilerSession; readonly sheet: () => string };
  resolveId(id: string): string | null;
  watchChange(id: string, change?: { readonly event?: string }): void;
  transform(
    this: { addWatchFile?: (id: string) => void; error: (err: string | { message: string }) => never },
    code: string,
    id: string,
  ): { code: string; map?: unknown } | null;
  generateBundle(
    this: { emitFile: (file: { type: "asset"; fileName: string; source: string }) => string },
    options: unknown,
    bundle: Record<string, { type: string; code?: string; modules?: Record<string, { renderedLength: number }> }>,
  ): void;
}

export function cordwain(options: RollupOptions = {}): CordwainRollupPlugin {
  const session = new CompilerSession({
    config: options.config,
    configFile: options.configFile,
    sources: options.sources,
    tokens: options.tokens ?? true,
    sourceAttributes: false,
    helpersImport: HELPERS,
    insertImport: INSERT,
    wasmPath: options.wasmPath,
  });
  const fileName = options.fileName ?? "cordwain.css";

  return {
    name: "cordwain-rollup",
    api: {
      session,
      sheet: () => session.stylesheet(),
    },

    resolveId(id: string): string | null {
      if (id === HELPERS) return resolveRuntimeModule("helpers");
      if (id === INSERT) return resolveRuntimeModule("insert");
      return null;
    },

    watchChange(id: string, change?: { readonly event?: string }): void {
      if (change?.event === "delete") {
        session.removeModule(id);
      }
      session.invalidateFile(id);
    },

    transform(code: string, id: string) {
      const out = session.transform(code, id, { dev: false, emitMap: true });
      if (!out) return null;
      for (const dep of out.watchFiles) this.addWatchFile?.(dep);
      if (out.result.problems.length) {
        this.error({
          message: `Cordwain could not compile styles in ${id}.\n\n${formatDiagnostics(id, code, out.result.problems)}`,
        });
      }
      if (!out.result.code) return null;
      return { code: out.result.code, map: out.result.map };
    },

    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((f) => f.type === "chunk");
      const used = new Set(
        chunks.flatMap((c) =>
          Object.entries(c.modules ?? {})
            .filter(([, m]) => m.renderedLength > 0)
            .map(([id]) => id),
        ),
      );
      const joinedCode = chunks.map((c) => c.code ?? "").join("\n");
      const css = session.stylesheet((modId, atom) => used.has(modId) || joinedCode.includes(atom.className));
      this.emitFile({ type: "asset", fileName, source: css });
    },
  };
}

export default cordwain;
