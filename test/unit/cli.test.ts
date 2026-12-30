import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const CLI_TS = resolve(import.meta.dir, "../../packages/cordwain/src/cli/index.ts");
const NATIVE_BIN = process.env.CORDWAIN_BIN ?? "/tmp/cordwain-target/release/cordwain";

function runCli(args: readonly string[], mode: "native" | "wasm") {
  const env: Record<string, string | undefined> = { ...process.env };
  if (mode === "native") {
    env.CORDWAIN_BIN = NATIVE_BIN;
    delete env.CORDWAIN_NO_NATIVE;
  } else {
    env.CORDWAIN_NO_NATIVE = "1";
    delete env.CORDWAIN_BIN;
  }
  return spawnSync("bun", [CLI_TS, ...args], { encoding: "utf8", env });
}

describe("cordwain check and cordwain explain (--json, native binary and wasm fallback)", () => {
  const modes: ("native" | "wasm")[] = existsSync(NATIVE_BIN) ? ["native", "wasm"] : ["wasm"];

  test("native binary and wasm fallback produce identical check --json output and exit codes", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-cli-")));
    try {
      const good = join(dir, "good.tsx");
      const bad = join(dir, "bad.tsx");
      writeFileSync(good, `import { style } from "cordwain";\nexport const ok = style({ px: 12, bg: "accent" });\n`);
      writeFileSync(bad, `import { style } from "cordwain";\nexport const err = style({ padding: 8, bg: "acent" });\n`);

      const outputs: Record<string, unknown> = {};
      for (const mode of modes) {
        const res = runCli(["check", dir, "--json"], mode);
        expect(res.status).toBe(1);
        const parsed = JSON.parse(res.stdout) as {
          ok: boolean;
          files: number;
          diagnostics: { code: string; file: string; line: number; column: number; suggestion?: string; fix?: { start: number; end: number; text: string } }[];
        };
        expect(parsed.ok).toBe(false);
        expect(parsed.files).toBe(2);
        expect(parsed.diagnostics.length).toBe(2);
        expect(parsed.diagnostics[0]!.code).toBe("CW001");
        expect(parsed.diagnostics[0]!.suggestion).toBe("p");
        expect(parsed.diagnostics[0]!.fix?.text).toBe("p");
        expect(parsed.diagnostics[1]!.code).toBe("CW003");
        expect(parsed.diagnostics[1]!.suggestion).toBe("accent");
        expect(parsed.diagnostics[1]!.fix?.text).toBe('"accent"');
        outputs[mode] = parsed;
      }
      if (modes.length === 2) {
        expect(outputs.wasm).toEqual(outputs.native);
      }

      // --fix fixes both mistakes and exits 0.
      const fixed = runCli(["check", dir, "--fix", "--json"], "wasm");
      expect(fixed.status).toBe(0);
      const fixedJson = JSON.parse(fixed.stdout) as { ok: boolean; fixed: number; diagnostics: unknown[] };
      expect(fixedJson.ok).toBe(true);
      expect(fixedJson.fixed).toBe(2);
      expect(fixedJson.diagnostics).toEqual([]);
      expect(readFileSync(bad, "utf8")).toContain('style({ p: 8, bg: "accent" })');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("cordwain explain --json shows winners, losers, IR v1, and matches between native and wasm", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-explain-")));
    try {
      const file = join(dir, "App.tsx");
      writeFileSync(
        file,
        `import { style } from "cordwain";\nexport const box = style({ p: 10, ps: 20, bg: { default: "well", hover: "raised" } }, { bg: "accent" });\n`,
      );

      const outputs: Record<string, unknown> = {};
      for (const mode of modes) {
        const res = runCli(["explain", `${file}:2`, "--json"], mode);
        expect(res.status).toBe(0);
        const parsed = JSON.parse(res.stdout) as {
          irVersion: number;
          file: string;
          target: string;
          line: number;
          calls: {
            kind: string;
            origin: string;
            entries: {
              property: string;
              longhand: string;
              status: "active" | "overridden";
              overriddenBy: { reason: string; property: string; layer: number } | null;
            }[];
          }[];
        };
        expect(parsed.irVersion).toBe(1);
        expect(parsed.target).toBe("web");
        expect(parsed.calls.length).toBe(1);
        const entries = parsed.calls[0]!.entries;
        // `p: 10` on `ps` lost to `ps: 20` (more-specific); `bg: well` lost to `bg: accent` (later-argument); `bg:hover` lost to base-reset!
        const pOnPs = entries.find((e) => e.property === "p" && e.longhand === "ps");
        expect(pOnPs?.status).toBe("overridden");
        expect(pOnPs?.overriddenBy?.reason).toBe("more-specific");
        expect(pOnPs?.overriddenBy?.property).toBe("ps");

        const bgHover = entries.find((e) => e.longhand === "bg" && e.overriddenBy?.reason === "base-reset");
        expect(bgHover?.status).toBe("overridden");

        const bgWinner = entries.find((e) => e.longhand === "bg" && e.status === "active");
        expect(bgWinner?.property).toBe("bg");
        outputs[mode] = parsed;
      }
      if (modes.length === 2) {
        expect(outputs.wasm).toEqual(outputs.native);
      }

      // Human-readable output and --ir flag work cleanly too.
      const human = runCli(["explain", `${file}:2`], "wasm");
      expect(human.status).toBe(0);
      expect(human.stdout).toContain("WON");
      expect(human.stdout).toContain("LOST");

      const ir = runCli(["explain", `${file}:2`, "--ir"], "wasm");
      expect(ir.status).toBe(0);
      expect(JSON.parse(ir.stdout).irVersion).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("phone availability", () => {
  const code = [
    'import { Tree, ColorField as Colour, Calendar, Button, type List } from "cordwain";',
    'import * as C from "cordwain";',
    'import { Image } from "elsewhere";',
    'function local(Tree, C, Button) { return <><Tree/><C.Tree/><Button form="x"/></>; }',
    'const view = <>🌙<Tree/><Colour/><C.Tree/><Button {...props} form="x"/><Image/></>;',
  ].join("\n");

  test("the compiler only returns phone metadata on phone targets", async () => {
    const { getWasmCompiler } = await import("../../packages/cordwain/src/compiler/wasm");
    const wasm = getWasmCompiler();
    const req = { file: "App.tsx", code };
    expect(wasm.compile(req)).not.toHaveProperty("componentImports");
    expect(wasm.compile(req)).not.toHaveProperty("jsxUses");
    for (const target of ["native", "ios", "android", "host"] as const) {
      const result = wasm.compile({ ...req, target });
      expect(result.componentImports).toHaveLength(5);
      expect(result.jsxUses).toHaveLength(4);
    }
  });

  for (const target of ["native", "ios", "android", "host", "web", undefined]) {
    test(`check ${target ?? "default"} resolves aliases, namespaces, unused imports and explicit props`, () => {
      const dir = realpathSync(mkdtempSync(join(tmpdir(), "cordwain-phone-")));
      try {
        const file = join(dir, "App.tsx");
        writeFileSync(file, code);
        const args = ["check", file, ...(target ? ["--target", target] : [])];
        const res = runCli([...args, "--json"], "wasm");
        const phone = target && target !== "web";
        expect(res.status).toBe(phone ? 1 : 0);
        const { diagnostics } = JSON.parse(res.stdout) as { diagnostics: import("../../packages/cordwain/src/compiler/wasm").Diagnostic[] };
        expect(diagnostics.map(d => code.slice(d.start, d.end))).toEqual(phone ? ["Calendar", "Tree", "Colour", "C.Tree", "form"] : []);
        if (!phone) return;
        for (const d of diagnostics) {
          expect(d.line).toBe(code.slice(0, d.start).split("\n").length);
          expect(d.column).toBe(d.start - code.lastIndexOf("\n", d.start));
          expect(d.file).toBe(file);
        }
        expect(diagnostics[2]?.message).toContain("ColorField does not exist on the phone.");
        expect(diagnostics[4]?.message).toBe('Button has no prop "form" on the phone. The host cannot submit an HTML form. Call the action in onClick.');
        expect(runCli(args, "native").stdout).toContain(diagnostics[4]!.message);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
});
