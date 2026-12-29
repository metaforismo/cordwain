import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { defaultConfig, themeCss, variableNames, type Config } from "../style/config";
import { auditColors, colorsOf } from "./audit";
import { parseColor, toHex, type Oklch } from "./color";
import { makeTheme } from "./make";
import { themes } from "./themes";
import { fromTokens, toTokens } from "./tokens";

const of = (...colors: string[]) => makeTheme(colors.map((c) => parseColor(c)!));
const full = (made: Partial<Config>): Config => ({ ...defaultConfig, ...made }) as Config;

describe("our own themes", () => {
  test("every text can be read on every surface, by WCAG 2 and by APCA", () => {
    for (const theme of ["light", "dark", "fair", "ledger"]) {
      const { pairs, low, unread } = auditColors(colorsOf({ ...defaultConfig, themes }, theme));
      expect([theme, low, unread]).toEqual([theme, [], []]);
      expect(pairs).toBeGreaterThan(80);
    }
  });
  test("the audit finds a text that is too pale, and says what it could not measure", () => {
    const audit = auditColors({ ...colorsOf(defaultConfig, "light"), "ink-secondary": "#BBBBBB", thread: "Highlight" });
    expect(audit.low.map((m) => m.token)).toEqual(Array(7).fill("ink-secondary"));
    expect(audit.unread).toEqual(["thread"]);
  });
});

describe("a theme from one to three colours", () => {
  test.each([0, 0.2, 0.4, 0.6, 0.8, 1])("any colour as light as %p makes one that can be read", (l) => {
    const grounds: (Oklch | undefined)[] = [undefined, { l: 0.97, c: 0.03, h: 90 }, { l: 0.12, c: 0.05, h: 260 }, { l: 0.55, c: 0.1, h: 20 }];
    for (let h = 0; h < 360; h += 60) for (const c of [0, 0.1, 0.3]) for (const ground of grounds) {
      const accent = { l, c, h };
      const made = makeTheme(ground ? [accent, { l: 0.6, c: 0.15, h: (h + 120) % 360 }, ground] : [accent]);
      for (const scheme of ["light", "dark"]) {
        const { low, unread } = auditColors(colorsOf(full(made), scheme));
        if (low.length || unread.length) throw new Error(`${JSON.stringify(accent)} ${ground?.l} ${scheme}: ${JSON.stringify([low[0], unread])}`);
      }
    }
  });
  test("what is given stays when it can, and what moves is said with its reason", () => {
    const yellow = of("#FFD400");
    expect(yellow.color.accent).toEqual(["#FFD400", "#FFD400"]);
    expect(yellow.moved.filter((m) => m.token === "accent")).toEqual([]);
    expect(yellow.notes.join()).toContain("pale");
    const blue = of("#0A84FF");
    expect(blue.moved.find((m) => m.token === "accent")).toEqual({ token: "accent", scheme: "light", from: "#0A84FF", to: blue.color.accent![0], why: "to carry its text" });
    expect(of("#D11A2A").notes.join()).toContain("destroys");
    expect(of("#00A37A", "#00A37A").notes.join()).toContain("look alike");
    const [, night] = of("#5B4BFF", "#FF7A00", "#101418").color.base!;
    expect(night).toBe("#101418");
  });
  test("it has every token of the default theme and no other, and none of its colours is left behind", () => {
    const made = of("#0A84FF", "#FF7A00", "#F6F1E4");
    expect([...variableNames(full(made))].sort()).toEqual([...variableNames(defaultConfig)].sort());
    const css = JSON.stringify(made);
    for (const old of ["39 22 27", "531C26", "7A2C35", "255 236 236", "255 226 226", "undefined", "NaN"]) expect(css).not.toContain(old);
    expect(() => makeTheme([])).toThrow("one to three");
  });
});

describe("the W3C token format", () => {
  test("out and in again is the same theme", () => {
    const { tokens, left } = toTokens(defaultConfig);
    expect(left).toEqual([expect.stringContaining("ease.spring")]);
    const back = fromTokens(JSON.parse(JSON.stringify(tokens)));
    expect(back.left).toEqual([]);
    for (const scale of ["color", "space", "radius", "control", "width", "dur", "z", "text"] as const) expect(JSON.stringify(back.config[scale]).replace(/0\./g, ".").replace(/\.(\d)0\b/g, ".$1").replace(/"0px"/g, '"0"')).toEqual(JSON.stringify(defaultConfig[scale]).replace(/0\./g, ".").replace(/\.(\d)0\b/g, ".$1"));
    expect(themeCss(full(back.config))).toContain("--ui-shadow-crease:inset 0px 0px 0px 2px #531C26");
  });
  test("a file from elsewhere: references, inherited types, root tokens, groups that extend others, other colour spaces", () => {
    const { config, left } = fromTokens({
      brand: { $type: "color", blue: { $value: { colorSpace: "hsl", components: [210, 100, 50] } }, red: { $value: { colorSpace: "srgb", components: [1, 0, 0], alpha: 0.5 } } },
      colors: { accent: { $root: { $value: "{brand.blue}" }, hover: { $value: { $ref: "#/brand/blue/$value" } } }, half: { $type: "color", $value: { colorSpace: "srgb", components: [{ $ref: "#/brand/red/$value/components/0" }, 0, 0] } } },
      spacing: { $type: "dimension", sm: { $value: { value: 0.5, unit: "rem" } } },
      radius: { $extends: "{spacing}", lg: { $value: { value: 20, unit: "px" }, $type: "dimension" } },
      font: { ui: { $type: "fontFamily", $value: ["Inter", "Fira Sans", "sans-serif"] } },
      typography: { body: { $type: "typography", $value: { fontFamily: "{font.ui}", fontSize: { value: 15, unit: "px" }, fontWeight: "medium", letterSpacing: { value: 0, unit: "px" }, lineHeight: 1.4 } } },
    });
    expect(left).toEqual([]);
    expect(config.color).toMatchObject({ "brand-blue": "#0080FF", "brand-red": "rgb(255 0 0 / 0.5)", accent: "#0080FF", "accent-hover": "#0080FF", half: "#FF0000", ink: defaultConfig.color.ink });
    expect([config.space!.sm, config.radius!.sm, config.radius!.lg, config.font!.ui]).toEqual(["0.5rem", "0.5rem", "20px", '"Inter", "Fira Sans", sans-serif']);
    expect(config.text!.body).toEqual({ size: "15px", line: "21px", weight: 500 });
  });
  test("what cannot be used is named, nothing gets into the style sheet, and nothing goes round for ever", () => {
    const deep = (n: number): object => (n ? { a: deep(n - 1) } : { $type: "color", $value: "{color.a}" });
    const { config, left } = fromTokens({
      color: {
        $type: "color", a: { $value: "{color.b}" }, b: { $value: "{color.a}" }, c: { $value: "{color.nowhere}" }, d: { $value: "#fff;}body{display:none" }, "x;y": { $value: { colorSpace: "srgb", components: [0, 0, 0] } },
        e: { $value: { colorSpace: "srgb", components: [0, 0, null] } }, f: 12, g: { $value: { $ref: "other.json#/a" } }, h: { $value: { colorSpace: "lab", components: [1, 2, 3] } }, i: { $value: { colorSpace: "lab", components: [1, 2, 3], hex: "#112233" } },
      },
      font: { $type: "fontFamily", ui: { $value: 'x;}*{color:red' }, code: { $value: ["url(a)"] } },
      space: { sm: { $type: "dimension", $value: { value: 1, unit: "vw" } }, md: { $type: "duration", $value: { value: 1, unit: "s" } }, lg: { $value: { value: 1, unit: "px" } } },
      loop: { $extends: "{loop}" }, one: { $extends: "{two}" }, two: { $extends: "{one}" }, deep: deep(50), size: { $type: "dimension", $value: { value: 1, unit: "px" } },
      ["__proto__x"]: { polluted: { $type: "color", $value: "{color.i}" } },
      ...(JSON.parse('{"__proto__":{"polluted":{"$type":"color","$value":"{color.i}"}}}') as object),
    });
    expect(Object.keys(config)).toEqual(["color"]);
    expect(Object.entries(config.color!).filter(([k]) => !Object.hasOwn(defaultConfig.color, k))).toEqual([["i", "#112233"]]);
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
    for (const [what, why] of [["color.a", "back to itself"], ["color.c", "nothing"], ["color.x;y", "variable"], ["color.e", "null is not a number"], ["color.g", "another file"], ["font.ui", "name of a font"], ["space.sm", "px or rem"], ["space.md", "duration"], ["space.lg", "$type"], ["loop", "circle"], ["one", "circle"], ["size", "place"]] as const) expect(left.find((l) => l.startsWith(`${what}:`)) ?? `nothing about ${what}`).toContain(why);
    for (const no of [null, 3, "x", []]) expect(() => fromTokens(no)).toThrow("one JSON object");
  });
});

describe("cordwain theme", () => {
  const cli = (...args: string[]) => spawnSync("bun", [resolve(import.meta.dir, "../cli/index.ts"), "theme", ...args], { encoding: "utf8" });
  const inFolder = (run: (at: (name: string) => string) => void) => {
    const dir = mkdtempSync(join(tmpdir(), "cordwain-theme-"));
    try {
      run((name) => join(dir, name));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  test("the theme goes to stdout, what it moved to stderr", () => {
    const { status, stdout, stderr } = cli("#0A84FF");
    expect(status).toBe(0);
    expect(Object.keys(JSON.parse(stdout) as object)).toEqual(["color", "shadow"]);
    expect(stderr).toContain("Moved accent in the light theme from #0A84FF to");
    expect(stderr).toContain("dark: 83 pairs measured, all can be read");
  });
  test("out to a file and in again, checked, and never over a file without being told", () => inFolder((at) => {
    expect(cli("oklch(0.5 0.2 300)", "--format", "tokens", "--out", at("t.json")).status).toBe(0);
    const again = cli("--import", at("t.json"), "--out", at("c.json"));
    expect([again.status, again.stdout]).toEqual([0, ""]);
    expect(cli("--check", at("c.json")).status).toBe(0);
    const before = readFileSync(at("c.json"), "utf8");
    const over = cli("#123456", "--out", at("c.json"));
    expect([over.status, over.stderr.includes("--force"), readFileSync(at("c.json"), "utf8") === before]).toEqual([2, true, true]);
    expect(cli("#123456", "--out", at("c.json"), "--force").status).toBe(0);
    writeFileSync(at("pale.json"), JSON.stringify({ color: { ink: ["#999999", "#EEEEEE"] } }));
    const pale = cli("--check", at("pale.json"), "--json");
    expect([pale.status, (JSON.parse(pale.stdout) as { ok: boolean }).ok]).toEqual([1, false]);
  }));
  test("wrong use says what is wrong, on stderr, with 2", () => inFolder((at) => {
    writeFileSync(at("bad.json"), "{");
    for (const [args, words] of [[[], "one to three"], [["red"], "not a colour"], [["#111", "#222", "#333", "#444"], "one to three"], [["#111", "--format", "pdf"], "no format"], [["#111", "--out"], "wants a value"], [["#111", "--wat"], "Unknown flag"], [["#111", "--check"], "one of them"], [["--import", at("none.json")], "no file"], [["--import", at("bad.json")], "not JSON"], [["#111", "--out", at("no/such/folder.json")], "ENOENT"]] as [string[], string][]) {
      const { status, stdout, stderr } = cli(...args);
      expect([args.join(" "), status, stdout]).toEqual([args.join(" "), 2, ""]);
      expect(stderr).toContain(words);
      expect(stderr).not.toContain("    at ");
    }
    expect(existsSync(at("no"))).toBe(false);
  }));
});
test("a colour out of reach of a screen keeps its hue", () => {
  const { h } = parseColor(toHex({ l: 0.7, c: 0.4, h: 150 }))!;
  expect(Math.abs(h - 150)).toBeLessThan(2);
});
