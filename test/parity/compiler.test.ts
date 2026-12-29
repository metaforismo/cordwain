import { describe, expect, test } from "bun:test";
import { transformSync } from "esbuild";
import { resolve as path } from "node:path";
import type { Atom } from "../../packages/cordwain/src/style/atoms";
import { defaultConfig } from "../../packages/cordwain/src/style/config";
import { dyn, is, merge, type Compiled } from "../../packages/cordwain/src/style/helpers";
import { resolve, type LooseObject } from "../../packages/cordwain/src/style/resolve";
import { variants as runtimeVariants } from "../../packages/cordwain/src/style/variants";
import { keyframes as runtimeKeyframes } from "../../packages/cordwain/src/style/keyframes";
import { getWasmCompiler } from "../../packages/cordwain/src/compiler/wasm";

const wasm = getWasmCompiler();
const HEAD = 'import { style, baseStyle, variants, keyframes } from "cordwain";\n';

const run = (code: string, name = "a.tsx", externals: Record<string, Record<string, unknown>> = {}) =>
  wasm.compile({
    file: name,
    code,
    config: defaultConfig,
    sources: ["cordwain", "cordwain/style"],
    emitCode: true,
    emitMap: true,
    emitIr: true,
    externals,
  });

const out = (body: string) => {
  const result = run(HEAD + body);
  expect(result.problems.map((p) => p.message)).toEqual([]);
  const code = (result.code ?? (HEAD + body)).replace(/^import \{[^}]+\} from "virtual:cordwain\/helpers";\s*/, "");
  return code.slice(HEAD.length);
};

const problems = (body: string) => run(HEAD + body).problems;

describe("what is known disappears", () => {
  test("an element keeps a plain class name", () => {
    expect(out(`const A = () => <div {...style({ px: 4, bg: "surface" === "x" ? "ink" : "control" })} id="a" />;`))
      .toBe('const A = () => <div className="x-ps-4 x-pe-4 x-bg-control" id="a" />;');
  });
  test("a call keeps an object", () => {
    expect(out("const s = style({ w: 4 });")).toBe('const s = ({ className: "x-w-4" });');
    expect(out("const s = style();")).toBe('const s = ({ className: "" });');
  });
  test("constants are followed", () => {
    expect(out(`const S = { md: 8, tone: { bg: "ink" } } as const; const G = S.md * 2; const s = style({ gapX: G, ...S.tone, w: -S["md"], h: \`\${S.md}px\` });`))
      .toContain('className: "x-gapX-16 x-bg-ink x-w--8 x-h-8px"');
  });
  test("a style made from another is flattened", () => {
    expect(out(`const base = style({ w: 4, h: 4 }); const s = style(base, { h: 8 });`)).toContain('const s = ({ className: "x-w-4 x-h-8" })');
    expect(out(`const all = { a: style({ w: 4 }) }; const s = style(all.a, { h: 8 });`)).toContain('const s = ({ className: "x-w-4 x-h-8" })');
  });
  test("types are ignored", () => {
    expect(out(`const s = style({ w: (4 as number)!, h: 8 satisfies number } as const);`)).toContain('"x-w-4 x-h-8"');
  });
  test("other class names pass through", () => {
    expect(out(`const s = <b {...style({ className: "cw-btn big" }, { w: 4 })} />;`)).toBe('const s = <b className="cw-btn big x-w-4" />;');
  });
});

describe("a choice chooses between classes", () => {
  test("one question is asked once", () => {
    const code = out(`const f = (on) => style({ w: 1, h: 2 }, on && { h: 4, bg: "ink", color: "accent" });`);
    expect(code).toBe('const f = (on) => ({ className: "x-w-1" + " " + (on ? "x-h-4 x-bg-ink x-color-accent" : "x-h-2") });');
  });
  test("in a value", () => {
    expect(out(`const f = (on) => <i {...style({ bg: on ? "ink" : "accent" })} />;`)).toBe('const f = (on) => <i className={(on ? "x-bg-ink" : "x-bg-accent")} />;');
  });
  test("a map with a key only known later", () => {
    const code = out(`const T = { a: "ink", b: "accent" } as const; const f = (k) => style({ bg: T[k] });`);
    expect(code).toContain('((k == "a") ? "x-bg-ink" : ((k == "b") ? "x-bg-accent" : ""))');
  });
  test("a map of styles", () => {
    const code = out(`const V = { a: style({ w: 1 }), b: style({ w: 2, h: 2 }) }; const f = (k) => style({ w: 9 }, V[k]);`);
    expect(code).not.toContain("__merge");
  });
});

describe("what changes becomes a variable", () => {
  test("and its class is only there when it has a value", () => {
    expect(out(`const f = (w) => <i {...style({ w })} />;`))
      .toBe('const f = (w) => <i className={((w || w === 0) ? "x-w-var" : "")} style={{ "--x-w": ((w || w === 0) ? __dyn(w, 1, "ui", "control-") : undefined) }} />;');
  });
  test("a function is called once", () => {
    const code = out(`const f = (g) => style({ w: g(1), h: g(2) });`);
    expect(code).toContain("const __0 = (g(1)); const __1 = (g(2));");
  });
  test("a function behind a choice is only called when it was chosen", () => {
    const code = out(`const f = (g, on) => style({ w: on ? g(1) : 4 });`);
    expect(code).toContain("const __0 = on ? (g(1)) : undefined;");
  });
});

describe("names mean what they mean where they are", () => {
  test("a parameter called style is not ours", () => {
    expect(out(`const f = ({ style }) => style({ px: 4 });`)).toBe(`const f = ({ style }) => style({ px: 4 });`);
  });
  test("a shadowed constant is not followed", () => {
    expect(out(`const W = 4; const f = (W) => style({ w: W });`)).toContain("x-w-var");
    expect(out(`const W = 4; { let W = 5; style({ w: W }); }`)).toContain("x-w-var");
    expect(out(`const W = 4; function f() { if (1) { var W = 5; } return style({ w: W }); }`)).toContain("x-w-var");
  });
  test("an object that changes is not constant", () => {
    for (const change of ["S.w = 5;", "S.w++;", "delete S.w;", "const T = S; T.w = 5;", "change(S);", "x = { S };"]) {
      expect(out(`const S = { w: 4 }; ${change} const s = style({ w: S.w });`)).toContain("x-w-var");
    }
  });
  test("a constant with a choice is not asked again elsewhere", () => {
    const code = out(`const f = (g) => { const tone = g() ? "ink" : "accent"; return style({ bg: tone }); };`);
    expect(code.split("g()").length).toBe(2);
  });
  test("an alias of the import works", () => {
    const code = `import { style as s } from "cordwain"; s({ w: 4 });`;
    expect(run(code).edits[0]!.text).toContain("x-w-4");
  });
  test("namespace imports (import * as c) compile", () => {
    const res = run(`import * as c from "cordwain"; const s = <div {...c.style({ px: 8, bg: "accent" })} />;`);
    expect(res.problems).toEqual([]);
    expect(res.code).toContain('className="x-ps-8 x-pe-8 x-bg-accent"');
  });
  test("another package's style is left alone", () => {
    expect(run(`import { style } from "elsewhere"; style({ w: 4 });`).edits).toEqual([]);
  });
});

describe("cross-module constants, variants and keyframes", () => {
  test("imported constants evaluate and record exact usedDeps", () => {
    const exported = wasm.extractExports({
      file: "tokens.ts",
      code: `export const GAP = 12; export const UNUSED = 99; export const CARD = { bg: "raised", r: "md" } as const;`,
      config: defaultConfig,
      sources: ["cordwain", "cordwain/style"],
    });
    const res = run(
      `import { style } from "cordwain";\nimport { GAP, CARD } from "./tokens";\nconst s = style({ gap: GAP, ...CARD });`,
      "a.tsx",
      { "./tokens": exported.constants },
    );
    expect(res.problems).toEqual([]);
    expect(res.code).toContain("x-gapY-12 x-gapX-12 x-bg-raised x-r-md");
    expect(res.usedDeps["./tokens"]).toEqual(["CARD", "GAP"]);
  });

  test("variants compiled output matches runtime variants (including slots and when)", () => {
    const code = `${HEAD}
export const button = variants({
  base: { r: "md", minH: 44 },
  size: { sm: { px: 10 }, md: { px: 14 } },
  tone: { plain: {}, danger: { bg: "danger", color: "on-danger" } },
  when: [{ size: "sm", tone: "danger", style: { fw: 600 } }],
  default: { size: "md", tone: "plain" },
});
export const card = variants({
  slots: ["root", "label"],
  base: { root: { p: 12 }, label: { color: "ink" } },
  tone: { plain: { root: { bg: "raised" } }, accent: { root: { bg: "accent" }, label: { color: "on-accent" } } },
  default: { tone: "plain" },
});`;
    const res = run(code);
    expect(res.problems).toEqual([]);
    const strip = (s: string) => s.replace(HEAD, "").replace(/^import \{[^}]+\} from "virtual:cordwain\/helpers";\s*/, "");
    const compiledJs = transformSync(strip(res.code!), { loader: "tsx", format: "cjs" }).code;
    const mod = { exports: {} as { button: (p?: object) => Compiled; card: (p?: object) => Record<string, Compiled> } };
    new Function("module", "exports", "__merge", compiledJs)(mod, mod.exports, merge);

    const rtButton = runtimeVariants({
      base: { r: "md", minH: 44 },
      size: { sm: { px: 10 }, md: { px: 14 } },
      tone: { plain: {}, danger: { bg: "danger", color: "on-danger" } },
      when: [{ size: "sm", tone: "danger", style: { fw: 600 } }],
      default: { size: "md", tone: "plain" },
    });
    const rtCard = runtimeVariants({
      slots: ["root", "label"],
      base: { root: { p: 12 }, label: { color: "ink" } },
      tone: { plain: { root: { bg: "raised" } }, accent: { root: { bg: "accent" }, label: { color: "on-accent" } } },
      default: { tone: "plain" },
    });

    for (const props of [undefined, {}, { size: "sm" }, { size: "sm", tone: "danger" }, { tone: "danger" }]) {
      expect(mod.exports.button(props).className.split(" ").sort()).toEqual(rtButton(props as never).className.split(" ").sort());
    }
    for (const props of [undefined, { tone: "plain" }, { tone: "accent" }]) {
      const c = mod.exports.card(props);
      const r = rtCard(props as never);
      expect(c.root!.className.split(" ").sort()).toEqual(r.root.className.split(" ").sort());
      expect(c.label!.className.split(" ").sort()).toEqual(r.label.className.split(" ").sort());
    }
  });

  test("keyframes matches runtime name and emits @keyframes CSS", () => {
    const res = run(`${HEAD}const spin = keyframes({ from: { rotate: "0deg" }, to: { rotate: "1turn" } }); const s = style({ animation: \`\${spin} 1s linear infinite\` });`);
    expect(res.problems).toEqual([]);
    const rtName = runtimeKeyframes({ from: { rotate: "0deg" }, to: { rotate: "1turn" } });
    expect(res.keyframes[0]!.name).toBe(rtName);
    const css = wasm.printStylesheet({ atoms: res.atoms, keyframes: res.keyframes, config: defaultConfig });
    expect(css).toContain(`@keyframes ${rtName}{from{rotate:0deg}to{rotate:1turn}}`);
    expect(css).toContain(`animation:${rtName} 1s linear infinite`);
  });
});

describe("mistakes have code, place, suggestion and fix", () => {
  const cases: [string, RegExp, number][] = [
    [`style({ bg: "acent" });`, /Did you mean "accent"/, 9],
    [`style({ w: 1, padding: 2 });`, /Use "p"/, 15],
    [`style({ bg: { hover: "ink", hoover: "ink" } });`, /Did you mean "hover"/, 29],
    [`style({ ...props });`, /Pass it as another argument/, 9],
    [`style({ [x]: 1 });`, /has to be known/, 9],
    [`style({ w() {} });`, /not functions/, 9],
    [`style(...list);`, /cannot be spread/, 7],
    [`style({ border: x });`, /known when the app is built/, 9],
    [`style({ content: x });`, /known when the app is built/, 9],
    [`style("px-4");`, /not a style/, 7],
    [`const f = style;`, /Call style\(\) where/, 11],
    [`async () => style({ w: await x() });`, /variable above/, 24],
    [`const f = (x) => { const o = { w: x }; return style(o); };`, /Wrap it in style/, 53],
    [`<div className="a" {...style({ w: 1 })} />;`, /only one of them survives/, 6],
    [`<div {...style({ w: x })} style={{}} />;`, /only one of them survives/, 27],
    [`const S = { w: 1 }; keep(S); style(S);`, /Add `as const`/, 36],
    [`style({ left: 0, start: 0 });`, /reading direction/, 7],
    [`style({ bg: { hover: x ? { dark: "ink" } : "ink" } });`, /inside each condition/, 15],
  ];
  for (const [body, message, column] of cases) {
    test(body, () => {
      const [first] = problems(body);
      expect(first?.message).toMatch(message);
      expect(first?.code).toMatch(/^CW\d{3}$/);
      expect([first!.line, first!.column]).toEqual([2, column]);
    });
  }
  test("all of them are found, not only the first, with fixes", () => {
    const found = problems(`style({ bg: "acent", colr: "ink", w: "12" }); style({ hh: 1 });`);
    expect(found.length).toBe(4);
    expect(found[0]!.fix?.text).toBe('"accent"');
    expect(found[1]!.fix?.text).toBe("color");
    expect(found[2]!.fix?.text).toBe("12");
  });
});

test("inside other code, and inside each other", () => {
  const code = out(`const f = (on, sx) => style({ w: 1 }, on ? style({ h: 1 }) : sx, { className: on ? "a" : "b" });`);
  expect(code).toContain('__merge({ className: "x-w-1" }, (on ? ({ className: "x-h-1" }) : sx), { className: on ? "a" : "b" })');
  expect(out(`const f = (sx) => style(sx ?? { w: 1 });`)).toContain('(sx != null ? sx : ({ className: "x-w-1" }))');
});

type Final = Record<string, string>;
function final(result: Compiled, atoms: readonly Atom[]): Final {
  const byName = new Map(atoms.map((a) => [a.className, a]));
  const variables = (result.style ?? {}) as Record<string, string>;
  const found: Final = {};
  for (const name of result.className.split(/\s+/).filter(Boolean)) {
    const a = byName.get(name);
    if (!a) {
      found[name] = "class";
      continue;
    }
    const slot = name.slice(0, name.indexOf("-", 2));
    expect(found[slot]).toBeUndefined();
    found[slot] = a.rule.slice(a.rule.lastIndexOf("{")).replace(/var\((--x-[\w-]+)\)/g, (_, v: string) => variables[v] ?? "MISSING");
  }
  return found;
}

describe("the compiled code does what the function would have done", () => {
  let seed = Number(process.env.SEED ?? 7);
  const random = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >>> 8) % n;
  };
  const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
  const PROPS = ["p", "px", "ps", "pt", "w", "size", "bg", "color", "gap", "gapX", "opacity", "r"];
  const isColor = (p: string) => p === "bg" || p === "color";
  const CONDITIONS = ["hover", "dark", "press", "md", "<500", "disabled"];
  const TESTS = ["a", "b", "!a", "n > 2", "k === 'x'", "call(a)", "a && b", "o.on"];

  function value(p: string, depth: number): string {
    const roll = random(12);
    if (depth > 0 && roll < 3) {
      const names = [...new Set([pick(CONDITIONS), pick(CONDITIONS), ...(random(3) ? ["default"] : [])])].sort(() => random(3) - 1);
      return `{ ${names.map((c) => `${JSON.stringify(c)}: ${simple(p, 1)}`).join(", ")} }`;
    }
    if (depth > 0 && roll === 3) return `${pick(TESTS)} ? ${value(p, 0)} : ${value(p, depth - 1)}`;
    return simple(p, depth);
  }
  function simple(p: string, depth: number): string {
    const roll = random(10);
    if (depth > 0 && roll < 2) return `(${pick(TESTS)} ? ${simple(p, 0)} : ${simple(p, 0)})`;
    if (roll === 2) return "undefined";
    if (roll === 3) return `${pick(["!a", "n > 2"])} && ${simple(p, 0)}`;
    if (isColor(p)) return roll < 6 ? pick(["t", "none", "TONES[k]", "call(t)", "o.tone"]) : pick(['"ink"', '"accent"', '"accent/20"', '"#fff"']);
    if (p === "opacity") return roll < 6 ? pick(["n", "none", "n / 10"]) : pick(["0", "1", "0.5"]);
    return roll < 6 ? pick(["n", "none", "call(n)", "n * 2", "`${n}px`", "SIZE", "o.size"]) : pick(["0", "4", "8", '"50%"', '"1rem"']);
  }
  const object = (): string => `{ ${[...new Set(Array.from({ length: 1 + random(4) }, () => pick(PROPS)))].map((p) => `${p}: ${value(p, 2)}`).join(", ")} }`;
  function argument(depth: number): string {
    const roll = random(9);
    if (roll === 0) return `${pick(TESTS)} && ${object()}`;
    if (roll === 1) return `(${pick(TESTS)} ? ${object()} : ${depth ? argument(depth - 1) : "undefined"})`;
    if (roll === 2) return "none";
    if (roll === 3) return pick(["NAMED", "MAP[k]", "sx", "a ? sx : { w: 3 }", "{ className: 'z' }", "sx ?? { w: 1 }", "RAW_STYLE"]);
    return object();
  }

  const PRELUDE = `
const TONES = { x: "ink", y: "accent", z: "danger/40" };
const SIZE = 12;
const RAW_STYLE = { w: 5, bg: { hover: "ink" } };
const NAMED = style({ w: 7, bg: { default: "well", hover: "raised" } });
const MAP = { x: style({ w: 1, bg: "ink" }), y: style({ p: { hover: 3 } }) };
`;
  const envs = [
    { a: true, b: false, n: 4, t: "accent", k: "x", none: undefined, o: { on: true, tone: "ink", size: 3 } },
    { a: false, b: true, n: 0, t: "#123456", k: "y", none: null, o: { on: false, tone: undefined, size: "sm" } },
    { a: true, b: true, n: 2.5, t: "accent/30", k: "nope", none: false, o: { on: 1, tone: "transparent", size: 0 } },
  ];

  test("in 4,000 random styles, each with three sets of values", () => {
    let dynamic = 0;
    for (let i = 0; i < 4000; i++) {
      const call = `style(${Array.from({ length: 1 + random(4) }, () => argument(2)).join(", ")})`;
      const code = `${HEAD}${PRELUDE}export const f = ({ a, b, n, t, k, none, o, sx, call }) => ${call};`;
      const result = run(code);
      if (result.problems.length) throw new Error(`${call}\n${result.problems.map((p) => p.message).join("\n")}`);
      const strip = (s: string) => s.replace(HEAD, "").replace(/^import \{[^}]+\} from "virtual:cordwain\/helpers";\s*/, "");
      const js = (text: string) => transformSync(strip(text), { loader: "tsx", format: "cjs" }).code;
      const compiled = js(result.code!);
      if (compiled.includes("__dyn")) dynamic++;
      const load = (text: string, names: Record<string, unknown>) => {
        const module = { exports: {} as { f: (env: object) => Compiled } };
        new Function("module", "exports", ...Object.keys(names), text)(module, module.exports, ...Object.values(names));
        return module.exports.f;
      };
      const seenAtoms: Atom[] = [];
      const reference = (...inputs: (LooseObject | Compiled | undefined | null | false)[]): Compiled => {
        const parts: Compiled[] = [];
        for (const input of inputs) {
          if (!input) continue;
          if ("className" in input) parts.push(input as Compiled);
          else {
            const atoms = resolve([input as LooseObject], "app", defaultConfig);
            seenAtoms.push(...atoms);
            parts.push({ className: atoms.map((x) => x.className).join(" ") });
          }
        }
        return merge(...parts);
      };
      const want = load(js(code), { style: reference });
      const have = load(compiled, { __merge: merge, __dyn: dyn, __is: is });
      for (const env of envs) {
        const calls: unknown[][] = [[], []];
        const sx = reference({ w: 11, h: 11 });
        const props = (list: unknown[]) => ({ ...env, sx: env.b ? sx : undefined, call: (v: unknown) => (list.push(v), v) });
        const expected = final(want(props(calls[0]!)), seenAtoms);
        const got = final(have(props(calls[1]!)), [...result.atoms, ...seenAtoms]);
        expect(got).toEqual(expected);
        expect(calls[1]).toEqual(calls[0]!);
      }
    }
    expect(dynamic).toBeGreaterThan(1000);
  }, 40_000);
});

test("the map leads back to the source", async () => {
  const { TraceMap, originalPositionFor } = (await import(path(import.meta.dir, "../../node_modules/@jridgewell/trace-mapping"))) as {
    TraceMap: new (map: object) => object;
    originalPositionFor: (map: object, at: { line: number; column: number }) => { line: number; column: number };
  };
  const code = `${HEAD}const A = () => <div {...style({ px: 4 })} id="here">\n  {boom()}\n</div>;\n`;
  const made = run(code);
  const map = new TraceMap(made.map!);
  for (const word of ["id=", "boom", "div>", "import"]) {
    const at = (text: string) => {
      const before = text.slice(0, text.indexOf(word)).split("\n");
      return { line: before.length, column: before.at(-1)!.length };
    };
    expect(originalPositionFor(map, at(made.code!))).toMatchObject(at(code));
  }
});
