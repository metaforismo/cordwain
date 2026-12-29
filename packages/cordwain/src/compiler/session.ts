/**
 * Shared bundler-agnostic compiler session.
 * Every bundler plugin (Vite, webpack, Next, esbuild, Bun, Rollup, Metro) only carries files to this host,
 * which talks to the Rust WASM compiler, resolves cross-module constants, tracks exact read dependencies
 * for incremental invalidation, and emits deterministic CSS.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Atom } from "../style/atoms";
import { defaultConfig, type Config } from "../style/config";
import {
  getWasmCompiler,
  type CompileResult,
  type CompileTarget,
  type Diagnostic,
  type KeyframeRecord,
  type WasmCompiler,
} from "./wasm";

export interface SessionOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly target?: CompileTarget;
  readonly tokens?: boolean;
  readonly sourceAttributes?: boolean;
  readonly root?: string;
  readonly helpersImport?: string;
  readonly insertImport?: string;
  readonly wasmPath?: string;
  /** Monorepo search roots (`watchFolders` / `nodeModulesPaths`) for workspace constant resolution. */
  readonly watchFolders?: readonly string[];
  readonly extraNodeModules?: Readonly<Record<string, string>>;
}

interface ModuleRecord {
  readonly sourceHash: string;
  readonly configHash: string;
  readonly depSnapshotHash: string;
  readonly result: CompileResult;
  /** Resolved file path -> set of export names actually read by this module. */
  readonly deps: ReadonlyMap<string, ReadonlySet<string>>;
}

interface ExportRecord {
  readonly sourceHash: string;
  readonly constants: Readonly<Record<string, unknown>>;
  readonly starReexports: readonly string[];
}

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SOURCES = ["cordwain", "cordwain/style"];
const EXTENSIONS = ["", ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"];

export function realPath(path: string): string {
  try {
    return join(realpathSync(dirname(path)), basename(path));
  } catch {
    return path;
  }
}

function sha1(text: string): string {
  return createHash("sha1").update(text).digest("hex");
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
}

export function resolveLocalFile(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(dirname(fromFile), specifier);
  const candidates = EXTENSIONS.map((ext) => base + ext);
  if (/\.m?js$/.test(base)) {
    const stem = base.replace(/\.m?js$/, "");
    candidates.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.mts`);
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      try {
        // Skip directories
        readFileSync(candidate, "utf8");
        return realPath(candidate);
      } catch {
        // Directory or unreadable
      }
    }
  }
  return null;
}

export function findImports(code: string): string[] {
  const specs = new Set<string>();
  for (const m of code.matchAll(/\b(?:from|import)\s*["']([^"']+)["']/g)) {
    if (m[1]) specs.add(m[1]);
  }
  return [...specs];
}

export function findRelativeImports(code: string): string[] {
  return findImports(code).filter((s) => s.startsWith("."));
}

export function formatDiagnostics(file: string, code: string, diagnostics: readonly Diagnostic[]): string {
  const lines = code.split("\n");
  return diagnostics
    .map((d) => {
      const width = String(d.line).length;
      const show = (n: number) => `${String(n).padStart(width)} | ${(lines[n - 1] ?? "").replaceAll("\t", " ").slice(0, 160)}`;
      const snippet = [...(d.line > 1 ? [show(d.line - 1)] : []), show(d.line), `${" ".repeat(width)} | ${" ".repeat(Math.max(0, d.column - 1))}^`].join("\n");
      return `${file}:${d.line}:${d.column} [${d.code}]\n${d.message}\n${snippet}`;
    })
    .join("\n\n");
}

/** Locates Cordwain's small runtime helper modules (`helpers` or `insert`) in either source or dist layout. */
export function resolveRuntimeModule(name: "helpers" | "insert"): string {
  const candidates = [
    resolve(here, `../style/${name}.ts`),
    resolve(here, `./${name}.js`),
    resolve(here, `../${name}.js`),
    resolve(here, `../../dist/${name}.js`),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`The ${name} module of cordwain is missing.`);
}

export class CompilerSession {
  readonly wasm: WasmCompiler;
  private config: Config;
  private configId: number;
  private configHash: string;
  private configFile: string | undefined;
  private readonly extraSources: readonly string[];
  private readonly target: CompileTarget;
  private readonly tokens: boolean;
  private readonly sourceAttributes: boolean;
  private root: string;
  private readonly helpersImport: string;
  private readonly insertImport: string;
  private readonly watchFolders: readonly string[];
  private readonly extraNodeModules: Readonly<Record<string, string>>;

  /** Own source folders so relative imports inside cordwain workspace resolve cleanly as Cordwain sources. */
  private readonly ownStyleDir: string;
  private readonly ownPkgDir: string;

  private readonly modules = new Map<string, ModuleRecord>();
  private readonly exportsCache = new Map<string, ExportRecord>();
  /** Resolved dependency file -> set of importer module keys that read a constant from it. */
  private readonly reverseDeps = new Map<string, Set<string>>();
  /** Count of actual WASM compile invocations (exposed for incremental invalidation tests). */
  public compileCount = 0;

  constructor(options: SessionOptions = {}) {
    this.wasm = getWasmCompiler(options.wasmPath);
    this.config = options.config ?? defaultConfig;
    this.configId = this.wasm.registerConfig(this.config);
    this.configHash = sha1(stableJson(this.config));
    this.configFile = options.configFile ? realPath(options.configFile) : undefined;
    this.extraSources = options.sources ?? [];
    this.target = options.target ?? "web";
    this.tokens = options.tokens ?? true;
    this.sourceAttributes = options.sourceAttributes ?? true;
    this.root = options.root ?? "";
    this.helpersImport = options.helpersImport ?? "virtual:cordwain/helpers";
    this.insertImport = options.insertImport ?? "virtual:cordwain/insert";
    this.watchFolders = (options.watchFolders ?? []).map((f) => realPath(f));
    this.extraNodeModules = options.extraNodeModules ?? {};
    this.ownStyleDir = realPath(resolve(here, "../style"));
    this.ownPkgDir = realPath(resolve(here, ".."));
  }

  /** Resolves a relative or monorepo workspace specifier to a local source file path. */
  resolveImportFile(fromFile: string, specifier: string): string | null {
    if (specifier.startsWith(".")) return resolveLocalFile(fromFile, specifier);
    if (specifier.startsWith("node:") || specifier === "react" || specifier === "react-native" || specifier.startsWith("cordwain")) {
      return null;
    }
    // Check explicit extraNodeModules mapping (Metro monorepo convention)
    for (const [pkg, targetDir] of Object.entries(this.extraNodeModules)) {
      if (specifier === pkg || specifier.startsWith(`${pkg}/`)) {
        const sub = specifier === pkg ? "" : specifier.slice(pkg.length + 1);
        const found = resolveLocalFile(join(targetDir, "__entry.ts"), sub ? `./${sub}` : "./index");
        if (found) return found;
        const pkgJson = join(targetDir, "package.json");
        if (!sub && existsSync(pkgJson)) {
          try {
            const parsed = JSON.parse(readFileSync(pkgJson, "utf8")) as { readonly main?: string; readonly module?: string; readonly source?: string };
            const entry = parsed.source ?? parsed.module ?? parsed.main;
            if (entry) {
              const resolved = resolveLocalFile(pkgJson, entry.startsWith(".") ? entry : `./${entry}`);
              if (resolved) return resolved;
            }
          } catch {
            // ignore malformed package.json
          }
        }
      }
    }
    // Check watchFolders / monorepo packages/* directories
    for (const folder of this.watchFolders) {
      const direct = join(folder, specifier);
      const fromDirect = resolveLocalFile(join(direct, "__entry.ts"), "./index");
      if (fromDirect) return fromDirect;
      const nmPath = join(folder, "node_modules", specifier);
      const pkgJson = join(nmPath, "package.json");
      if (existsSync(pkgJson)) {
        try {
          const parsed = JSON.parse(readFileSync(pkgJson, "utf8")) as { readonly main?: string; readonly module?: string; readonly source?: string };
          const entry = parsed.source ?? parsed.module ?? parsed.main ?? "index.ts";
          const resolved = resolveLocalFile(pkgJson, entry.startsWith(".") ? entry : `./${entry}`);
          if (resolved) return resolved;
        } catch {
          // ignore
        }
      }
    }
    return null;
  }

  setRoot(root: string): void {
    this.root = root;
  }

  getConfig(): Config {
    return this.config;
  }

  getConfigHash(): string {
    return this.configHash;
  }

  getConfigFile(): string | undefined {
    return this.configFile;
  }

  /**
   * Updates the active config. Returns the exact list of compiled module IDs that must recompile
   * (empty if the config did not change).
   */
  updateConfig(next: Config): string[] {
    const nextHash = sha1(stableJson(next));
    if (nextHash === this.configHash) return [];
    this.config = next;
    this.configId = this.wasm.registerConfig(next);
    this.configHash = nextHash;
    const affected = [...this.modules.keys()];
    return affected;
  }

  /** Computes the allowed Cordwain import specifiers for a given source file. */
  sourcesForFile(file: string): string[] {
    const list = [...DEFAULT_SOURCES, ...this.extraSources];
    return list;
  }

  private isOwnCordwainSpecifier(fromFile: string, specifier: string): boolean {
    if (!specifier.startsWith(".")) return false;
    const resolved = realPath(resolve(dirname(fromFile), specifier)).replace(/\.[jt]s$/, "");
    return [
      this.ownStyleDir,
      `${this.ownStyleDir}/index`,
      `${this.ownStyleDir}/runtime`,
      this.ownPkgDir,
      `${this.ownPkgDir}/index`,
    ].includes(resolved);
  }

  shouldProcess(file: string, code: string): boolean {
    const clean = file.split("?")[0]!;
    if (!/\.[mc]?[jt]sx?$/.test(clean)) return false;
    if (clean.includes("/node_modules/")) return false;
    if (dirname(realPath(clean)) === this.ownStyleDir) return false;
    // Fast pre-check before touching WASM (allows namespace or re-export usage too).
    return /\b(style|baseStyle|variants|keyframes)\b/.test(code);
  }

  private readExports(resolvedFile: string, depth = 0): ExportRecord {
    if (depth > 4) return { sourceHash: "", constants: {}, starReexports: [] };
    let code = "";
    try {
      code = readFileSync(resolvedFile, "utf8");
    } catch {
      return { sourceHash: "", constants: {}, starReexports: [] };
    }
    const sourceHash = sha1(code);
    const cached = this.exportsCache.get(resolvedFile);
    if (cached && cached.sourceHash === sourceHash) return cached;

    const specs = findImports(code);
    const nestedExternals: Record<string, Record<string, unknown>> = {};
    const extraCordwainSources = this.sourcesForFile(resolvedFile);
    for (const s of specs) {
      if (this.isOwnCordwainSpecifier(resolvedFile, s)) {
        extraCordwainSources.push(s);
        continue;
      }
      const target = this.resolveImportFile(resolvedFile, s);
      if (target && target !== resolvedFile) {
        const sub = this.readExports(target, depth + 1);
        if (Object.keys(sub.constants).length) nestedExternals[s] = { ...sub.constants };
      }
    }

    const extracted = this.wasm.extractExports({
      file: resolvedFile,
      code,
      configId: this.configId,
      sources: extraCordwainSources,
      externals: nestedExternals,
    });
    const merged: Record<string, unknown> = { ...extracted.constants };
    for (const star of extracted.starReexports) {
      const target = resolveLocalFile(resolvedFile, star);
      if (target && target !== resolvedFile) {
        Object.assign(merged, this.readExports(target, depth + 1).constants);
      }
    }
    const rec: ExportRecord = { sourceHash, constants: merged, starReexports: extracted.starReexports };
    this.exportsCache.set(resolvedFile, rec);
    return rec;
  }

  private moduleKey(cleanFile: string, target: CompileTarget): string {
    return target === this.target ? cleanFile : `${target}::${cleanFile}`;
  }

  private stripModuleKey(key: string): string {
    const idx = key.indexOf("::");
    return idx >= 0 ? key.slice(idx + 2) : key;
  }

  /**
   * Notifies the session that a file on disk changed (HMR / watch).
   * Re-extracts its exported constants and returns ONLY the importer module IDs
   * whose actually-read constant values changed (or all compiled modules if configFile changed).
   */
  invalidateFile(changedFile: string): string[] {
    const clean = realPath(changedFile.split("?")[0]!);
    if (this.configFile && clean === this.configFile) {
      return [...new Set([...this.modules.keys()].map((k) => this.stripModuleKey(k)))];
    }

    const prevExports = this.exportsCache.get(clean);
    this.exportsCache.delete(clean);
    const importers = this.reverseDeps.get(clean);
    if (!importers || importers.size === 0) return [];

    const nextExports = existsSync(clean) ? this.readExports(clean) : { sourceHash: "", constants: {}, starReexports: [] };
    const affected = new Set<string>();
    for (const importerKey of importers) {
      const mod = this.modules.get(importerKey);
      const readNames = mod?.deps.get(clean);
      if (!readNames || readNames.size === 0) continue;
      let changed = false;
      for (const name of readNames) {
        const before = prevExports ? stableJson(prevExports.constants[name]) : undefined;
        const after = stableJson(nextExports.constants[name]);
        if (before !== after) {
          changed = true;
          break;
        }
      }
      if (changed) affected.add(this.stripModuleKey(importerKey));
    }
    return [...affected];
  }

  /** Removes a deleted/unloaded module so none of its CSS rules linger. */
  removeModule(id: string): void {
    const clean = realPath(id.split("?")[0]!);
    for (const key of [...this.modules.keys()]) {
      if (this.stripModuleKey(key) !== clean) continue;
      const prev = this.modules.get(key);
      if (prev) {
        for (const depFile of prev.deps.keys()) {
          this.reverseDeps.get(depFile)?.delete(key);
        }
        this.modules.delete(key);
      }
    }
  }

  /** Computes a deterministic cache key for Metro or external persistent caches. */
  cacheKey(file: string, code: string, target: CompileTarget = this.target): string {
    const clean = realPath(file.split("?")[0]!);
    const modKey = this.moduleKey(clean, target);
    const existing = this.modules.get(modKey);
    const configFileHash = this.configFile && existsSync(this.configFile) ? sha1(readFileSync(this.configFile, "utf8")) : "";
    const depHashes: string[] = [];
    if (existing) {
      // Exact read-constant values only: editing an unused export in tokens.ts does NOT bust the cache key!
      for (const [depFile, names] of [...existing.deps.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const ex = this.readExports(depFile);
        for (const n of [...names].sort()) {
          depHashes.push(`${depFile}#${n}=${stableJson(ex.constants[n])}`);
        }
      }
    } else {
      const specs = findImports(code);
      for (const s of specs.sort()) {
        const depPath = this.resolveImportFile(clean, s);
        if (depPath) depHashes.push(`${s}=${this.readExports(depPath).sourceHash}`);
      }
    }
    return sha1(`abi${this.wasm.abiVersion()}|${target}|${this.configHash}|${configFileHash}|${sha1(code)}|${depHashes.join(",")}`);
  }

  /**
   * Compiles one module via WASM. Uses cached compilation if source, config, and all read external constants
   * are unchanged. Returns `{ result, watchFiles, fromCache }` where `watchFiles` includes config + read deps.
   */
  transform(
    code: string,
    id: string,
    options: { readonly dev?: boolean; readonly emitMap?: boolean; readonly emitIr?: boolean; readonly target?: CompileTarget } = {},
  ): { readonly result: CompileResult; readonly watchFiles: readonly string[]; readonly fromCache: boolean } | null {
    const file = id.split("?")[0]!;
    if (!this.shouldProcess(file, code)) return null;
    const cleanFile = realPath(file);
    const effTarget = options.target ?? this.target;
    const modKey = this.moduleKey(cleanFile, effTarget);
    const sourceHash = sha1(code);

    // Gather relative & monorepo workspace imports & external constants.
    const specs = findImports(code);
    const sources = this.sourcesForFile(cleanFile);
    const specToPath = new Map<string, string>();
    const externals: Record<string, Record<string, unknown>> = {};
    for (const s of specs) {
      if (this.isOwnCordwainSpecifier(cleanFile, s)) {
        sources.push(s);
        continue;
      }
      const depPath = this.resolveImportFile(cleanFile, s);
      if (depPath) {
        specToPath.set(s, depPath);
        const ex = this.readExports(depPath);
        if (Object.keys(ex.constants).length) externals[s] = { ...ex.constants };
      }
    }

    // Check incremental cache: hit if source, config, AND every constant this module actually read are unchanged!
    const existing = this.modules.get(modKey);
    if (existing && existing.sourceHash === sourceHash && existing.configHash === this.configHash) {
      const snapshotParts: string[] = [];
      for (const [depFile, names] of existing.deps) {
        const cur = this.readExports(depFile);
        for (const n of [...names].sort()) {
          snapshotParts.push(`${depFile}#${n}=${stableJson(cur.constants[n])}`);
        }
      }
      const curSnapshotHash = sha1(snapshotParts.join("|"));
      if (curSnapshotHash === existing.depSnapshotHash) {
        const watchFiles = this.watchFilesFor(existing.deps);
        return { result: existing.result, watchFiles, fromCache: true };
      }
    }

    this.compileCount++;
    const result = this.wasm.compile({
      file,
      code,
      configId: this.configId,
      sources,
      target: effTarget,
      dev: options.dev ?? false,
      sourceAttributes: this.sourceAttributes,
      root: this.root,
      helpersImport: this.helpersImport,
      insertImport: this.insertImport,
      moduleId: cleanFile,
      emitCode: true,
      emitMap: options.emitMap ?? true,
      emitIr: options.emitIr ?? false,
      externals,
    });

    // Update reverse dependency graph from exact `usedDeps` reported by Rust compiler.
    if (existing) {
      for (const depFile of existing.deps.keys()) {
        this.reverseDeps.get(depFile)?.delete(modKey);
      }
    }
    const deps = new Map<string, Set<string>>();
    const snapshotParts: string[] = [];
    for (const [spec, names] of Object.entries(result.usedDeps)) {
      const depPath = specToPath.get(spec);
      if (!depPath || !names.length) continue;
      let set = deps.get(depPath);
      if (!set) deps.set(depPath, (set = new Set()));
      const cur = this.readExports(depPath);
      for (const n of [...names].sort()) {
        set.add(n);
        snapshotParts.push(`${depPath}#${n}=${stableJson(cur.constants[n])}`);
      }
      let rev = this.reverseDeps.get(depPath);
      if (!rev) this.reverseDeps.set(depPath, (rev = new Set()));
      rev.add(modKey);
    }

    if (
      result.edits.length ||
      result.problems.length ||
      result.atoms.length ||
      result.keyframes.length ||
      result.nativeTables
    ) {
      this.modules.set(modKey, {
        sourceHash,
        configHash: this.configHash,
        depSnapshotHash: sha1(snapshotParts.join("|")),
        result,
        deps,
      });
    } else {
      this.modules.delete(modKey);
    }

    return { result, watchFiles: this.watchFilesFor(deps), fromCache: false };
  }

  private watchFilesFor(deps: ReadonlyMap<string, ReadonlySet<string>>): string[] {
    const out: string[] = [...deps.keys()];
    if (this.configFile) out.push(this.configFile);
    return out;
  }

  /**
   * Produces byte-identical deterministic CSS from all active modules (or a filtered subset),
   * regardless of the order in which modules were compiled.
   */
  stylesheet(filter?: (moduleId: string, atom: Atom) => boolean, includeTokens = this.tokens): string {
    const atoms: Atom[] = [];
    const keyframes: KeyframeRecord[] = [];
    // Sort by moduleId for total determinism even before Rust's internal canonical sort.
    for (const [id, rec] of [...this.modules.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      for (const a of rec.result.atoms) {
        if (!filter || filter(id, a)) atoms.push(a);
      }
      keyframes.push(...rec.result.keyframes);
    }
    return this.wasm.printStylesheet({
      atoms,
      keyframes,
      configId: this.configId,
      tokens: includeTokens,
    });
  }

  moduleIds(): string[] {
    return [...this.modules.keys()];
  }

  atomsFor(id: string): readonly Atom[] {
    return this.modules.get(realPath(id.split("?")[0]!))?.result.atoms ?? [];
  }
}
