/**
 * Thin JS wrapper around Cordwain's Rust WebAssembly compiler (`compiler.wasm`).
 * Own tiny linear-memory ABI: no wasm-bindgen, no runtime dependencies.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Atom } from "../style/atoms";
import type { Config } from "../style/config";

export interface Fix {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface Diagnostic {
  readonly code: string;
  readonly severity: "error" | "warning";
  readonly file?: string;
  readonly message: string;
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
  readonly endLine: number;
  readonly endColumn: number;
  readonly suggestion?: string;
  readonly fix?: Fix;
}

export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface KeyframeRecord {
  readonly name: string;
  readonly body: string;
}

export interface SourceMap {
  readonly version: 3;
  readonly file: string;
  readonly sources: readonly string[];
  readonly sourcesContent: readonly string[];
  readonly names: readonly string[];
  readonly mappings: string;
}

export interface HostBundleManifest {
  readonly format: "CWHT";
  readonly version: number;
  readonly byteLength: number;
  readonly binaryBase64: string;
  readonly themes: readonly { readonly id: number; readonly scheme: number; readonly name: string }[];
  readonly tables: readonly {
    readonly tableId: number;
    readonly name: string;
    readonly deps: number;
    readonly flags: number;
    readonly baseRecordCount: number;
    readonly variantCount: number;
  }[];
}

export interface PlatformMatrix {
  readonly version: number;
  readonly targets: readonly string[];
  readonly properties: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly conditions: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly pseudoElements: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export type CompileTarget = "web" | "native" | "ios" | "android" | "host";

export interface ComponentPosition {
  readonly name: string;
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
}

interface ComponentReference extends ComponentPosition {
  readonly binding: number;
  readonly attributes?: readonly ComponentPosition[];
}

export interface CompileResult {
  /** Phone targets only. A namespace binding has the name "*". */
  readonly componentImports?: readonly ComponentReference[];
  /** A named tag inherits its import name. A namespace tag supplies its member name. */
  readonly jsxUses?: readonly ComponentReference[];
  readonly edits: readonly Edit[];
  readonly atoms: readonly Atom[];
  readonly nativeTables?: Readonly<Record<string, unknown>>;
  readonly hostBundle?: HostBundleManifest;
  readonly keyframes: readonly KeyframeRecord[];
  readonly problems: readonly Diagnostic[];
  readonly helpers: readonly ("merge" | "dyn" | "is")[];
  readonly head: number;
  readonly code?: string;
  readonly map?: SourceMap;
  readonly usedDeps: Readonly<Record<string, readonly string[]>>;
  readonly ir?: unknown;
}

export interface ExplainResult {
  readonly irVersion: number;
  readonly file: string;
  readonly target: string;
  readonly line: number;
  readonly calls: readonly unknown[];
  readonly diagnostics: readonly Diagnostic[];
}

export interface ExtractedExports {
  readonly constants: Readonly<Record<string, unknown>>;
  readonly starReexports: readonly string[];
}

export interface CompileRequest {
  readonly file: string;
  readonly code: string;
  readonly configId?: number;
  readonly config?: Config;
  readonly sources?: readonly string[];
  readonly target?: CompileTarget;
  readonly dev?: boolean;
  readonly sourceAttributes?: boolean;
  readonly root?: string;
  readonly helpersImport?: string;
  readonly insertImport?: string;
  readonly moduleId?: string;
  readonly emitCode?: boolean;
  readonly emitMap?: boolean;
  readonly emitIr?: boolean;
  readonly externals?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

interface WasmExports {
  readonly memory: WebAssembly.Memory;
  readonly abi_version: () => number;
  readonly alloc: (len: number) => number;
  readonly dealloc: (ptr: number, len: number) => void;
  readonly result_len: () => number;
  readonly set_config: (ptr: number, len: number) => number;
  readonly compile_module: (ptr: number, len: number) => number;
  readonly explain_module: (ptr: number, len: number) => number;
  readonly extract_module_exports: (ptr: number, len: number) => number;
  readonly print_stylesheet: (ptr: number, len: number) => number;
  readonly platform_matrix: () => number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const here = dirname(fileURLToPath(import.meta.url));

function findWasmPath(): string {
  const candidates = [
    resolve(here, "./compiler.wasm"),
    resolve(here, "../compiler.wasm"),
    resolve(here, "../../compiler.wasm"),
    resolve(here, "../../dist/compiler.wasm"),
  ];
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  throw new Error(`Cordwain compiler.wasm not found (checked ${candidates.join(", ")}).`);
}

let cachedInstance: WasmCompiler | null = null;

export class WasmCompiler {
  private readonly exports: WasmExports;
  private readonly configIds = new WeakMap<Config, number>();

  constructor(bytes: Uint8Array) {
    const mod = new WebAssembly.Module(bytes as BufferSource);
    const inst = new WebAssembly.Instance(mod, {});
    this.exports = inst.exports as unknown as WasmExports;
  }

  abiVersion(): number {
    return this.exports.abi_version();
  }

  private writeBytes(bytes: Uint8Array): number {
    const ptr = this.exports.alloc(bytes.length);
    new Uint8Array(this.exports.memory.buffer, ptr, bytes.length).set(bytes);
    return ptr;
  }

  private readAndFree(ptr: number): string {
    const len = this.exports.result_len();
    if (!ptr || !len) return "{}";
    const view = new Uint8Array(this.exports.memory.buffer, ptr, len);
    const text = decoder.decode(view);
    this.exports.dealloc(ptr, len);
    return text;
  }

  private buildFrame(metaJson: string, source: string): Uint8Array {
    const metaBytes = encoder.encode(metaJson);
    const srcBytes = encoder.encode(source);
    const frame = new Uint8Array(8 + metaBytes.length + srcBytes.length);
    const dv = new DataView(frame.buffer);
    dv.setUint32(0, metaBytes.length, true);
    frame.set(metaBytes, 4);
    dv.setUint32(4 + metaBytes.length, srcBytes.length, true);
    frame.set(srcBytes, 8 + metaBytes.length);
    return frame;
  }

  private callFrame<T>(fn: (ptr: number, len: number) => number, meta: object, source: string): T {
    const frame = this.buildFrame(JSON.stringify(meta), source);
    const ptr = this.writeBytes(frame);
    const resPtr = fn(ptr, frame.length);
    this.exports.dealloc(ptr, frame.length);
    const text = this.readAndFree(resPtr);
    const parsed = JSON.parse(text) as T & { readonly error?: string };
    if (parsed && typeof parsed === "object" && "error" in parsed && typeof parsed.error === "string") {
      throw new Error(`Cordwain compiler error: ${parsed.error}`);
    }
    return parsed;
  }

  registerConfig(config: Config): number {
    const existing = this.configIds.get(config);
    if (existing !== undefined) return existing;
    const bytes = encoder.encode(JSON.stringify(config));
    const ptr = this.writeBytes(bytes);
    const id = this.exports.set_config(ptr, bytes.length);
    this.exports.dealloc(ptr, bytes.length);
    if (id < 0) throw new Error("Cordwain compiler rejected config.");
    this.configIds.set(config, id);
    return id;
  }

  compile(req: CompileRequest): CompileResult {
    const configId = req.configId ?? (req.config ? this.registerConfig(req.config) : 0);
    const { code, config: _c, ...rest } = req;
    return this.callFrame<CompileResult>(this.exports.compile_module, { ...rest, configId }, code);
  }

  explain(req: {
    readonly file: string;
    readonly code: string;
    readonly line: number;
    readonly column?: number;
    readonly config?: Config;
    readonly configId?: number;
    readonly sources?: readonly string[];
    readonly target?: CompileTarget;
    readonly externals?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  }): ExplainResult {
    const configId = req.configId ?? (req.config ? this.registerConfig(req.config) : 0);
    const { code, config: _c, ...rest } = req;
    return this.callFrame<ExplainResult>(this.exports.explain_module, { ...rest, configId }, code);
  }

  extractExports(req: {
    readonly file: string;
    readonly code: string;
    readonly config?: Config;
    readonly configId?: number;
    readonly sources?: readonly string[];
    readonly externals?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  }): ExtractedExports {
    const configId = req.configId ?? (req.config ? this.registerConfig(req.config) : 0);
    const { code, config: _c, ...rest } = req;
    return this.callFrame<ExtractedExports>(this.exports.extract_module_exports, { ...rest, configId }, code);
  }

  printStylesheet(req: {
    readonly atoms: readonly Atom[];
    readonly keyframes?: readonly KeyframeRecord[];
    readonly config?: Config;
    readonly configId?: number;
    readonly tokens?: boolean;
  }): string {
    const configId = req.configId ?? (req.config ? this.registerConfig(req.config) : 0);
    const payload = encoder.encode(
      JSON.stringify({
        configId,
        tokens: req.tokens ?? false,
        atoms: req.atoms,
        keyframes: req.keyframes ?? [],
      }),
    );
    const ptr = this.writeBytes(payload);
    const resPtr = this.exports.print_stylesheet(ptr, payload.length);
    this.exports.dealloc(ptr, payload.length);
    const parsed = JSON.parse(this.readAndFree(resPtr)) as { readonly css?: string; readonly error?: string };
    if (parsed.error) throw new Error(parsed.error);
    return parsed.css ?? "";
  }

  /** Returns the compiler-generated platform capability matrix JSON object. */
  platformMatrix(): PlatformMatrix {
    const resPtr = this.exports.platform_matrix();
    return JSON.parse(this.readAndFree(resPtr)) as PlatformMatrix;
  }

  /** Returns the raw deterministic platform capability matrix JSON string. */
  platformMatrixJson(): string {
    const resPtr = this.exports.platform_matrix();
    return this.readAndFree(resPtr);
  }
}

export function getWasmCompiler(wasmPath?: string): WasmCompiler {
  if (!wasmPath && cachedInstance) return cachedInstance;
  const path = wasmPath ?? findWasmPath();
  const bytes = readFileSync(path);
  const inst = new WasmCompiler(bytes);
  if (!wasmPath) cachedInstance = inst;
  return inst;
}
