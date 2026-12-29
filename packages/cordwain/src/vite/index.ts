/**
 * Vite plugin for Cordwain (compatible with Vite 6, 7, and 8).
 * Carries source files to the Rust WebAssembly compiler, supports incremental HMR without stale rules,
 * tracks read constants and config files, and emits byte-deterministic CSS.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defaultConfig, themeCss, type Config } from "../style/config";
import { themeScript } from "../style/theme-script";
import {
  CompilerSession,
  formatDiagnostics,
  realPath,
  resolveRuntimeModule,
} from "../compiler/session";

export interface CordwainViteOptions {
  /** Your tokens, from `defineConfig`. Default: the ones of the kit. */
  readonly config?: Config;
  /** Optional path to a config file to watch for changes. */
  readonly configFile?: string;
  /** More import paths `style` can come from, for example an alias. */
  readonly sources?: readonly string[];
  /** Name of the CSS file in the build. A `[hash]` is added unless the name ends in `.css`. Default "cordwain". */
  readonly fileName?: string;
  /** Writes the variables of the themes into the CSS. Turn off when the page has them already. */
  readonly tokens?: boolean;
  /** Puts a small script in the page's head that sets the saved theme before the first paint. Default false. */
  readonly themeScript?: boolean | { readonly storageKey?: string };
  /** While developing, `data-style="src/App.tsx:12"` on every element with a style. Default true. */
  readonly sourceAttributes?: boolean;
  /** Optional explicit path to `compiler.wasm`. */
  readonly wasmPath?: string;
}

const here = dirname(fileURLToPath(import.meta.url));
const HELPERS = "virtual:cordwain/helpers";
const INSERT = "virtual:cordwain/insert";

interface ModuleGraphLike<T> {
  getModulesByFile(file: string): Set<T> | undefined;
}

/**
 * Compiles every `style()`, `baseStyle()`, `variants()`, and `keyframes()` call via Cordwain's WASM compiler,
 * and writes the rules to one deterministic CSS file.
 */
export function cordwain(options: CordwainViteOptions = {}): Plugin {
  const config = options.config ?? defaultConfig;
  const session = new CompilerSession({
    config,
    configFile: options.configFile,
    sources: options.sources,
    tokens: options.tokens ?? true,
    sourceAttributes: options.sourceAttributes ?? true,
    helpersImport: HELPERS,
    insertImport: INSERT,
    wasmPath: options.wasmPath,
  });
  const own = realPath(resolve(here, "../style"));
  let dev = false;
  let base = "/";
  let asset = "";
  const script = options.themeScript;
  const headScript = script
    ? [{ tag: "script", children: themeScript(typeof script === "object" ? script : {}), injectTo: "head-prepend" as const }]
    : [];

  const collectHmrUpdates = <T>(file: string, modules: readonly T[], graph?: ModuleGraphLike<T>): T[] | undefined => {
    const affectedFiles = session.invalidateFile(file);
    if (!affectedFiles.length || !graph) return undefined;
    const out = new Set<T>(modules);
    for (const depFile of affectedFiles) {
      const mods = graph.getModulesByFile(depFile);
      if (mods) for (const m of mods) out.add(m);
    }
    return [...out];
  };

  const plugin: Plugin = {
    name: "cordwain-style",
    enforce: "pre",

    configResolved(resolved) {
      dev = resolved.command === "serve";
      session.setRoot(resolved.root);
      base = resolved.base;
    },

    resolveId(id) {
      if (id === HELPERS) return resolveRuntimeModule("helpers");
      if (id === INSERT) return resolveRuntimeModule("insert");
      return undefined;
    },

    transform(code, id) {
      const out = session.transform(code, id, { dev, emitMap: true });
      if (!out) return undefined;
      for (const dep of out.watchFiles) this.addWatchFile(dep);
      if (out.result.problems.length) {
        const [first] = out.result.problems;
        const file = id.split("?")[0]!;
        const all = formatDiagnostics(file, code, out.result.problems);
        this.error({
          message: `${out.result.problems.length === 1 ? "A style" : `${out.result.problems.length} styles`} could not be compiled.\n\n${all}`,
          id: file,
          loc: { file, line: first!.line, column: Math.max(0, first!.column - 1) },
        });
      }
      if (!out.result.code) return undefined;
      return { code: out.result.code, map: out.result.map as never };
    },

    handleHotUpdate(ctx) {
      return collectHmrUpdates(ctx.file, ctx.modules, ctx.server.moduleGraph);
    },

    hotUpdate(ctx) {
      return collectHmrUpdates(ctx.file, ctx.modules, this.environment?.moduleGraph);
    },

    renderStart() {
      if (dev) return;
      const name = options.fileName ?? "cordwain";
      asset = this.emitFile({
        type: "asset",
        ...(name.endsWith(".css") ? { fileName: name } : { name: `${name}.css` }),
      });
    },

    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === "chunk");
      const used = new Set(
        chunks.flatMap((chunk) =>
          Object.entries(chunk.modules)
            .filter(([, part]) => part.renderedLength > 0)
            .map(([id]) => realPath(id.split("?")[0]!)),
        ),
      );
      const code = chunks.map((chunk) => chunk.code).join("\n");
      const css = session.stylesheet(
        (modId, atom) => used.has(modId) || code.includes(atom.className),
        options.tokens !== false,
      );
      this.setAssetSource(asset, css);

      const isRuntime = (id: string) => id.startsWith(own) && /\/runtime\.[jt]s$/.test(id);
      const ships = Object.values(bundle).some(
        (chunk) =>
          chunk.type === "chunk" &&
          Object.entries(chunk.modules).some(([id, part]) => isRuntime(id) && part.renderedLength > 0),
      );
      if (!ships) return;
      const left = [...this.getModuleIds()].filter(
        (id) =>
          !id.startsWith(own) &&
          !id.startsWith(here) &&
          !id.includes("/node_modules/") &&
          /\b(?:style|baseStyle)\s*\(/.test(this.getModuleInfo(id)?.code ?? "") &&
          this.getModuleInfo(id)!.importedIds.some((i) => i.startsWith(own) || i.includes("/cordwain/")),
      );
      if (left.length) {
        this.warn(
          `Some style() calls were not compiled, so the runtime ships with the app. These files import style in a way the plugin does not know (see its "sources" option): ${left.join(", ")}`,
        );
      }
    },

    transformIndexHtml: {
      order: "post",
      handler(_, context) {
        if (dev) {
          return [
            ...headScript,
            ...(options.tokens === false
              ? []
              : [{ tag: "style", attrs: { id: "ui-theme" }, children: themeCss(session.getConfig()), injectTo: "head-prepend" as const }]),
          ];
        }
        if (!context.bundle) return headScript;
        const wanted = options.fileName ?? "cordwain";
        const file = Object.values(context.bundle).find((f) => {
          if (f.type !== "asset") return false;
          const legacyName = (f as { readonly name?: string }).name;
          return (f.names ?? []).includes(`${wanted}.css`) || legacyName === `${wanted}.css` || f.fileName === wanted;
        });
        return file
          ? [...headScript, { tag: "link", attrs: { rel: "stylesheet", crossorigin: true, href: base + file.fileName }, injectTo: "head-prepend" as const }]
          : headScript;
      },
    },
    api: {
      session,
      sheet: () => session.stylesheet(),
      asset: () => asset,
    },
  };

  return plugin;
}

export default cordwain;
