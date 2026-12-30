#!/usr/bin/env node
/**
 * Cordwain CLI (`cordwain check` and `cordwain explain`, with `--json`).
 * Runs the native Rust binary when available, and falls back seamlessly to the WebAssembly compiler.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultConfig, type Config } from "../style/config";
import { findRelativeImports, formatDiagnostics, resolveLocalFile } from "../compiler/session";
import { getWasmCompiler, type CompileTarget, type Diagnostic } from "../compiler/wasm";
import { phoneDiagnostics } from "./platforms";
import { THEME_HELP, themeCommand } from "../theme/command";

const HELP = `Cordwain compiler CLI

  cordwain check [paths...] [--json] [--fix] [--config file.json] [--target web|native|ios|android|host]
  cordwain explain <file>:<line>[:<col>] [--json] [--ir] [--config file.json] [--target web|native|ios|android|host]
  cordwain matrix [--json]
${THEME_HELP}`;

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE_EXTS = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]);

function findNativeBinary(): string | null {
  if (process.env.CORDWAIN_NO_NATIVE === "1") return null;
  const ext = process.platform === "win32" ? ".exe" : "";
  const candidates = [
    process.env.CORDWAIN_BIN,
    resolve(here, `./cordwain-bin${ext}`),
    resolve(here, `../cordwain-bin${ext}`),
    resolve(here, `../../../../crates/compiler/target/release/cordwain${ext}`),
  ];
  for (const c of candidates) {
    if (c && existsSync(c)) return c;
  }
  return null;
}

function collectFiles(paths: readonly string[]): string[] {
  const found = new Set<string>();
  const walk = (p: string) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isFile()) {
      if (SOURCE_EXTS.has(extname(p).toLowerCase())) found.add(p);
      return;
    }
    if (st.isDirectory()) {
      for (const entry of readdirSync(p, { withFileTypes: true })) {
        if (entry.isSymbolicLink()) continue;
        if (entry.name === "node_modules" || entry.name === "dist" || entry.name === "target" || entry.name.startsWith(".")) continue;
        walk(join(p, entry.name));
      }
    }
  };
  for (const p of paths) walk(p);
  return [...found].sort();
}

function loadConfig(path: string | undefined): Config {
  if (!path) return defaultConfig;
  const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<Config>;
  return { ...defaultConfig, ...parsed } as Config;
}

function gatherExternals(
  file: string,
  code: string,
  configId: number,
  sources: readonly string[],
  exportCache: Map<string, Readonly<Record<string, unknown>>>,
  wasm = getWasmCompiler(),
): Record<string, Readonly<Record<string, unknown>>> {
  const externals: Record<string, Readonly<Record<string, unknown>>> = {};
  for (const spec of findRelativeImports(code)) {
    const resolved = resolveLocalFile(file, spec);
    if (!resolved) continue;
    let constants = exportCache.get(resolved);
    if (!constants) {
      const depCode = readFileSync(resolved, "utf8");
      constants = wasm.extractExports({ file: resolved, code: depCode, configId, sources }).constants;
      exportCache.set(resolved, constants);
    }
    if (Object.keys(constants).length) externals[spec] = constants;
  }
  return externals;
}

function runCheckWasm(args: readonly string[]): number {
  let jsonMode = false;
  let fixMode = false;
  let configPath: string | undefined;
  let target: CompileTarget = "web";
  const sources = ["cordwain", "cordwain/style"];
  const paths: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--json") jsonMode = true;
    else if (arg === "--fix") fixMode = true;
    else if (arg === "--config") configPath = args[++i];
    else if (arg === "--target") target = (args[++i] ?? "web") as CompileTarget;
    else if (arg === "--source") {
      const s = args[++i];
      if (s) sources.push(s);
    } else if (arg.startsWith("--")) {
      process.stderr.write(`Unknown flag "${arg}".\n`);
      return 2;
    } else {
      paths.push(arg);
    }
  }
  if (!paths.length) paths.push(".");

  const wasm = getWasmCompiler();
  const config = loadConfig(configPath);
  const configId = wasm.registerConfig(config);
  const files = collectFiles(paths);
  const exportCache = new Map<string, Readonly<Record<string, unknown>>>();
  const allDiagnostics: (Diagnostic & { readonly file: string })[] = [];
  const fileCodes = new Map<string, string>();
  let fixedCount = 0;

  for (const file of files) {
    let code = readFileSync(file, "utf8");
    const externals = gatherExternals(file, code, configId, sources, exportCache, wasm);
    let res = wasm.compile({ file, code, configId, sources, target, externals });

    if (fixMode && res.problems.length) {
      const fixes = res.problems
        .flatMap((d) => (d.fix ? [d.fix] : []))
        .sort((a, b) => a.start - b.start || a.end - b.end);
      const nonOverlapping = fixes.filter((f, idx) => idx === 0 || f.start >= fixes[idx - 1]!.end);
      if (nonOverlapping.length) {
        let updated = code;
        for (const f of [...nonOverlapping].reverse()) {
          updated = updated.slice(0, f.start) + f.text + updated.slice(f.end);
        }
        writeFileSync(file, updated);
        code = updated;
        fixedCount += nonOverlapping.length;
        res = wasm.compile({ file, code, configId, sources, target, externals });
      }
    }

    const problems = target === "web" ? res.problems : phoneDiagnostics(res, code);
    if (problems.length) {
      fileCodes.set(file, code);
      for (const d of problems) allDiagnostics.push({ ...d, file });
    }
  }

  const ok = allDiagnostics.length === 0;
  if (jsonMode) {
    process.stdout.write(`${JSON.stringify({ ok, files: files.length, fixed: fixedCount, diagnostics: allDiagnostics })}\n`);
  } else if (ok) {
    process.stdout.write(`Checked ${files.length} files: no errors${fixedCount ? ` (${fixedCount} fixed)` : ""}.\n`);
  } else {
    for (const d of allDiagnostics) {
      process.stdout.write(`${formatDiagnostics(d.file, fileCodes.get(d.file) ?? "", [d])}\n\n`);
    }
    process.stdout.write(`Found ${allDiagnostics.length} problem(s) across ${files.length} files.\n`);
  }
  return ok ? 0 : 1;
}

function parseLocation(spec: string): { readonly file: string; readonly line: number; readonly column?: number } {
  const m = /^(.*?):(\d+)(?::(\d+))?$/.exec(spec);
  if (m) {
    return {
      file: m[1]!,
      line: Number(m[2]),
      ...(m[3] !== undefined ? { column: Number(m[3]) } : {}),
    };
  }
  return { file: spec, line: 0 };
}

function formatValueBrief(v: Record<string, unknown>): string {
  if (v.kind === "static") return `${String(v.css)} (${String(v.className)})`;
  if (v.kind === "dynamic") return `var(${String(v.variable)}) (${String(v.className)})`;
  if (v.kind === "branch") {
    const yes = v.yes ? formatValueBrief(v.yes as Record<string, unknown>) : "none";
    const no = v.no ? formatValueBrief(v.no as Record<string, unknown>) : "none";
    return `${String(v.test)} ? ${yes} : ${no}`;
  }
  return String(v);
}

function runExplainWasm(args: readonly string[]): number {
  let jsonMode = false;
  let irMode = false;
  let configPath: string | undefined;
  let target: CompileTarget = "web";
  const sources = ["cordwain", "cordwain/style"];
  let locArg: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--json") jsonMode = true;
    else if (arg === "--ir") irMode = true;
    else if (arg === "--config") configPath = args[++i];
    else if (arg === "--target") target = (args[++i] ?? "web") as CompileTarget;
    else if (arg === "--source") {
      const s = args[++i];
      if (s) sources.push(s);
    } else if (arg.startsWith("--")) {
      process.stderr.write(`Unknown flag "${arg}".\n`);
      return 2;
    } else {
      locArg = arg;
    }
  }
  if (!locArg) {
    process.stderr.write(`Missing file:line argument.\n\n${HELP}`);
    return 2;
  }

  const { file, line, column } = parseLocation(locArg);
  const code = readFileSync(file, "utf8");
  const wasm = getWasmCompiler();
  const config = loadConfig(configPath);
  const configId = wasm.registerConfig(config);
  const externals = gatherExternals(file, code, configId, sources, new Map(), wasm);
  const explained = wasm.explain({ file, code, line, column, configId, sources, target, externals });

  if (jsonMode) {
    process.stdout.write(`${JSON.stringify(explained)}\n`);
  } else if (irMode) {
    process.stdout.write(`${JSON.stringify({ irVersion: explained.irVersion, file: explained.file, target: explained.target, calls: explained.calls })}\n`);
  } else if (!explained.calls.length) {
    process.stdout.write(`No Cordwain call found at ${file}:${line}.\n`);
  } else {
    for (const rawCall of explained.calls) {
      const c = rawCall as {
        readonly kind: string;
        readonly origin: string;
        readonly span: { readonly line: number; readonly column: number };
        readonly entries: readonly {
          readonly property: string;
          readonly cssProperties: readonly string[];
          readonly pseudo: string;
          readonly conditions: readonly { readonly name: string }[];
          readonly value: Record<string, unknown>;
          readonly overriddenBy: { readonly reason: string; readonly property: string; readonly layer: number } | null;
        }[];
      };
      process.stdout.write(`${c.kind} (${c.origin}, target=${target}) at ${file}:${c.span.line}:${c.span.column}\n`);
      for (const e of c.entries) {
        const conds = e.conditions.map((cn) => cn.name);
        const condTxt = conds.length ? ` [${conds.join("+")}]` : "";
        const status = e.overriddenBy
          ? `LOST (${e.overriddenBy.reason} to ${e.overriddenBy.property} in layer ${e.overriddenBy.layer})`
          : "WON";
        process.stdout.write(`  ${e.property} -> ${e.cssProperties.join(", ")}${e.pseudo}${condTxt}  (${formatValueBrief(e.value)})  [${status}]\n`);
      }
    }
  }
  return 0;
}

export function runCli(argv: readonly string[]): number {
  if (!argv.length || argv[0] === "-h" || argv[0] === "--help") {
    process.stdout.write(HELP);
    return 0;
  }
  if (argv[0] === "theme") return themeCommand(argv.slice(1));
  // Only the packaged CLI has the phone availability list.
  const targetIndex = argv.lastIndexOf("--target");
  if (argv[0] === "check" && targetIndex > 0 && ["native", "ios", "android", "host"].includes(argv[targetIndex + 1] ?? "")) {
    return runCheckWasm(argv.slice(1));
  }
  const nativeBin = findNativeBinary();
  if (nativeBin) {
    const res = spawnSync(nativeBin, [...argv], { stdio: "inherit" });
    if (!res.error) return res.status ?? 0;
  }
  const [cmd, ...rest] = argv;
  if (cmd === "check") return runCheckWasm(rest);
  if (cmd === "explain") return runExplainWasm(rest);
  if (cmd === "matrix") {
    process.stdout.write(`${getWasmCompiler().platformMatrixJson()}\n`);
    return 0;
  }
  process.stderr.write(`Unknown command "${cmd}".\n\n${HELP}`);
  return 2;
}

// Execute when invoked as a script.
const isDirect = process.argv[1] && fileURLToPath(import.meta.url).endsWith(process.argv[1].replace(/^file:\/\//, ""));
if (isDirect || (process.argv[1] && process.argv[1].endsWith("cli.js"))) {
  process.exit(runCli(process.argv.slice(2)));
}
