import { readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import type { Atom } from "../style/atoms";
import { defaultConfig, themeCss, type Config } from "../style/config";
import { print } from "../style/sheet";
import { themeScript } from "../style/theme-script";
import { compile } from "./compile";
import { applyEdits } from "./edits";
import { devRules, frame, sourceAttributes } from "./dev";

export interface CordwainViteOptions {
  /** Your tokens, from `defineConfig`. Default: the ones of the kit. */
  readonly config?: Config;
  /** More import paths `style` can come from, for example an alias. */
  readonly sources?: readonly string[];
  /** Name of the CSS file in the build. A `[hash]` is added unless the name ends in `.css`. Default "ui". */
  readonly fileName?: string;
  /** Writes the variables of the themes into the CSS. Turn off when the page has them already. */
  readonly tokens?: boolean;
  /** Puts a small script in the page's head that sets the saved theme before the first paint. Default false. */
  readonly themeScript?: boolean | { readonly storageKey?: string };
  /** While developing, `data-style="src/App.tsx:12"` on every element with a style. Default true. */
  readonly sourceAttributes?: boolean;
}

const here = dirname(fileURLToPath(import.meta.url));
const HELPERS = "virtual:cordwain/helpers";
const INSERT = "virtual:cordwain/insert";
const NAMES = ["cordwain", "cordwain/style"];

/** Without links on the way. The last part may have no extension, so only its folder has to exist. */
function realPath(path: string): string {
  try {
    return join(realpathSync(dirname(path)), basename(path));
  } catch {
    return path;
  }
}

/** The two small modules the compiled code needs, from the source or from the built package. */
function moduleFile(name: "helpers" | "insert"): string {
  for (const candidate of [resolvePath(here, `../style/${name}.ts`), resolvePath(here, `./${name}.js`)]) {
    try {
      readFileSync(candidate);
      return candidate;
    } catch {
      // Not this layout.
    }
  }
  throw new Error(`The ${name} module of cordwain is missing.`);
}

/**
 * Compiles every `style()` in the app to class names, and writes the rules to one CSS file.
 * A style that cannot be compiled stops the build with its file, line and column.
 */
export function cordwain(options: CordwainViteOptions = {}): Plugin {
  const config = options.config ?? defaultConfig;
  const sources = new Set([...NAMES, ...(options.sources ?? [])]);
  const own = realPath(resolvePath(here, "../style"));
  const kit = realPath(resolvePath(here, ".."));
  const atoms = new Map<string, readonly Atom[]>();
  const sheet = (all: Iterable<readonly Atom[]> = atoms.values()) => (options.tokens === false ? "" : themeCss(config)) + print([...all].flat(), config);
  let dev = false;
  let root = "";
  let base = "/";
  let asset = "";
  const script = options.themeScript;
  const headScript = script ? [{ tag: "script", children: themeScript(typeof script === "object" ? script : {}), injectTo: "head-prepend" as const }] : [];

  return {
    name: "cordwain-style",
    enforce: "pre",

    configResolved(resolved) {
      dev = resolved.command === "serve";
      root = resolved.root;
      base = resolved.base;
    },

    resolveId(id) {
      if (id === HELPERS) return moduleFile("helpers");
      if (id === INSERT) return moduleFile("insert");
      return undefined;
    },

    transform(code, id) {
      const file = id.split("?")[0]!;
      if (!/\.[mc]?[jt]sx?$/.test(file) || file.includes("/node_modules/") || !/\b(style|baseStyle)\b/.test(code) || (dirname(file) === own)) return undefined;
      const isSource = (specifier: string) =>
        sources.has(specifier) || (specifier.startsWith(".") && [own, `${own}/index`, `${own}/runtime`, kit, `${kit}/index`].includes(realPath(resolvePath(dirname(file), specifier)).replace(/\.[jt]s$/, "")));
      const result = compile(code, file, { config, isSource });
      if (result.problems.length) {
        const [first] = result.problems;
        const all = result.problems.map((p) => `${file}:${p.line}:${p.column}\n${p.message}\n${frame(code, p)}`).join("\n\n");
        this.error({ message: `${result.problems.length === 1 ? "A style" : `${result.problems.length} styles`} could not be compiled.\n\n${all}`, id: file, loc: { file, line: first!.line, column: first!.column - 1 } });
      }
      if (!result.edits.length) {
        atoms.delete(id);
        return undefined;
      }
      atoms.set(id, result.atoms);

      let head = "";
      const names = [...result.helpers].map((h) => `${h} as __${h}`);
      if (names.length) head += `import { ${names.join(", ")} } from ${JSON.stringify(HELPERS)}; `;
      const edits = [...result.edits];
      if (dev) {
        // Before the first line of the module runs, so nothing is ever drawn without its rules.
        head += `import { insert as __insert } from ${JSON.stringify(INSERT)}; __insert(${JSON.stringify(devRules(result.atoms, config))}); `;
        if (options.sourceAttributes !== false) edits.push(...sourceAttributes(code, file, root, result.edits));
      }
      if (head) edits.push({ start: result.head, end: result.head, text: result.head ? ` ${head}` : head });
      return applyEdits(code, edits, file);
    },

    renderStart() {
      if (dev) return;
      const name = options.fileName ?? "cordwain";
      asset = this.emitFile({ type: "asset", ...(name.endsWith(".css") ? { fileName: name } : { name: `${name}.css` }) });
    },

    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === "chunk");
      const used = new Set(chunks.flatMap((chunk) => Object.entries(chunk.modules).filter(([, part]) => part.renderedLength > 0).map(([id]) => id)));
      const code = chunks.map((chunk) => chunk.code).join("\n");
      // Controls nobody uses are gone from the JavaScript, so their rules go too. A class that is still written anywhere
      // keeps its rule, also when a bundler has moved the text of a module into another one.
      this.setAssetSource(asset, sheet([...atoms].map(([id, list]) => (used.has(id) ? list : list.filter((atom) => code.includes(atom.className))))));

      const isRuntime = (id: string) => id.startsWith(own) && /\/runtime\.[jt]s$/.test(id);
      const ships = Object.values(bundle).some((chunk) => chunk.type === "chunk" && Object.entries(chunk.modules).some(([id, part]) => isRuntime(id) && part.renderedLength > 0));
      if (!ships) return;
      const left = [...this.getModuleIds()].filter((id) => !id.startsWith(own) && !id.startsWith(here) && !id.includes("/node_modules/") && /\b(?:style|baseStyle)\s*\(/.test(this.getModuleInfo(id)?.code ?? "") && this.getModuleInfo(id)!.importedIds.some((i) => i.startsWith(own) || i.includes("/ui/")));
      if (left.length) this.warn(`Some style() calls were not compiled, so the compiler ships with the app. These files import style in a way the plugin does not know (see its "sources" option): ${left.join(", ")}`);
    },

    transformIndexHtml: {
      order: "post",
      handler(_, context) {
        if (dev) {
          return [...headScript, ...(options.tokens === false ? [] : [{ tag: "style", attrs: { id: "ui-theme" }, children: themeCss(config), injectTo: "head-prepend" as const }])];
        }
        if (!context.bundle) return headScript;
        const file = Object.values(context.bundle).find((f) => f.type === "asset" && (f.names ?? []).includes(`${options.fileName ?? "cordwain"}.css`) || f.fileName === options.fileName);
        return file ? [...headScript, { tag: "link", attrs: { rel: "stylesheet", crossorigin: true, href: base + file.fileName }, injectTo: "head-prepend" as const }] : headScript;
      },
    },
    api: { sheet, asset: () => asset },
  };
}

export default cordwain;
