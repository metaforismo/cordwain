// Minimal strict ambient declarations for Node built-in modules used by build plugins and CLI.
declare namespace NodeJS {
  interface Process {
    readonly argv: string[];
    readonly env: Record<string, string | undefined>;
    readonly platform: string;
    cwd(): string;
    exit(code?: number): never;
    stdout: { write(chunk: string): boolean };
    stderr: { write(chunk: string): boolean };
  }
}
declare const process: NodeJS.Process;

declare module "node:fs" {
  export interface Dirent {
    readonly name: string;
    isDirectory(): boolean;
    isFile(): boolean;
    isSymbolicLink(): boolean;
  }
  export interface Stats {
    isDirectory(): boolean;
    isFile(): boolean;
    readonly mtimeMs: number;
    readonly size: number;
  }
  export function existsSync(path: string | URL): boolean;
  export function mkdirSync(path: string | URL, options?: { recursive?: boolean }): string | undefined;
  export function mkdtempSync(prefix: string): string;
  export function readdirSync(path: string | URL): string[];
  export function readdirSync(path: string | URL, options: { withFileTypes: true }): Dirent[];
  export function readFileSync(path: string | URL): Uint8Array;
  export function readFileSync(path: string | URL, encoding: "utf8" | "utf-8"): string;
  export function realpathSync(path: string | URL): string;
  export function rmSync(path: string | URL, options?: { recursive?: boolean; force?: boolean }): void;
  export function statSync(path: string | URL): Stats;
  export function writeFileSync(path: string | URL, data: string | Uint8Array): void;
}

declare module "node:path" {
  export function basename(path: string, suffix?: string): string;
  export function dirname(path: string): string;
  export function extname(path: string): string;
  export function isAbsolute(path: string): boolean;
  export function join(...paths: string[]): string;
  export function normalize(path: string): string;
  export function relative(from: string, to: string): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
  export function pathToFileURL(path: string): URL;
}

declare module "node:child_process" {
  export interface SpawnSyncResult {
    readonly status: number | null;
    readonly stdout: string;
    readonly stderr: string;
    readonly error?: Error;
  }
  export function spawnSync(
    command: string,
    args: readonly string[],
    options?: { readonly encoding?: "utf8"; readonly stdio?: "inherit" | "pipe"; readonly cwd?: string; readonly env?: Record<string, string | undefined> },
  ): SpawnSyncResult;
}

declare module "node:crypto" {
  export interface Hash {
    update(data: string | Uint8Array): this;
    digest(encoding: "hex" | "base64"): string;
  }
  export function createHash(algorithm: string): Hash;
}

declare module "node:module" {
  export interface NodeRequire {
    (id: string): unknown;
    resolve(id: string): string;
  }
  export function createRequire(filename: string | URL): NodeRequire;
}
