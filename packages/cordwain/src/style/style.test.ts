import { describe, expect, test } from "bun:test";
import { atom, dynamicAtom, targets, conditionsOf } from "./atoms";
import { defaultConfig, defineConfig, themeCss } from "./config";
import { dyn, merge } from "./helpers";
import { propertyNames, property } from "./properties";
import { resolve, type LooseObject } from "./resolve";
import { print, wrapped } from "./sheet";

const css = (...objects: LooseObject[]) => print(resolve(objects, "app", defaultConfig), defaultConfig);
const names = (...objects: LooseObject[]) => resolve(objects, "app", defaultConfig).map((a) => a.className).join(" ");
const declared = (...objects: LooseObject[]) =>
  Object.fromEntries(resolve(objects, "app", defaultConfig).map((a) => [a.className.replace(/^x-([^-]+)-.*/, "$1"), /\{([^}]*)\}$/.exec(a.rule)![1]!.replace(/^[^:]+:/, "")]));

describe("values", () => {
  const cases: [LooseObject, string][] = [
    [{ pt: 4 }, "padding-top:4px"],
    [{ pt: 0 }, "padding-top:0"],
    [{ mt: -4 }, "margin-top:-4px"],
    [{ mt: "-sm" }, "margin-top:calc(var(--ui-space-sm)*-1)"],
    [{ pt: "sm" }, "padding-top:var(--ui-space-sm)"],
    [{ pt: "2xl" }, "padding-top:var(--ui-space-2xl)"],
    [{ pt: "1.5rem" }, "padding-top:1.5rem"],
    [{ w: "calc(100% - $space-sm)" }, "width:calc(100% - var(--ui-space-sm))"],
    [{ w: 0.1 + 0.2 }, "width:0.3px"],
    [{ w: 1e-9 }, "width:0"],
    [{ opacity: 0.5 }, "opacity:0.5"],
    [{ lineHeight: 20 }, "line-height:20px"],
    [{ bg: "accent" }, "background-color:var(--ui-accent)"],
    [{ bg: "accent/12" }, "background-color:color-mix(in srgb,var(--ui-accent) 12%,transparent)"],
    [{ bg: "#FFF" }, "background-color:#FFF"],
    [{ bg: "rgb(0 0 0 / .5)" }, "background-color:rgb(0 0 0 / .5)"],
    [{ bg: "transparent" }, "background-color:transparent"],
    [{ r: "sm" }, "border-radius:var(--ui-radius-sm)"],
    [{ borderT: "line" }, "border-top:var(--ui-width-hairline) solid var(--ui-line)"],
    [{ borderT: "2px dashed accent" }, "border-top:2px dashed var(--ui-accent)"],
    [{ borderT: "1px rgb(0 0 0 / .2)" }, "border-top:1px solid rgb(0 0 0 / .2)"],
    [{ borderT: 0 }, "border-top:0 none"],
    [{ shadow: "float" }, "box-shadow:var(--ui-shadow-float)"],
    [{ shadow: "0 0 0 2px $accent" }, "box-shadow:0 0 0 2px var(--ui-accent)"],
    [{ z: "popover" }, "z-index:var(--ui-z-popover)"],
    [{ duration: "fast" }, "transition-duration:var(--ui-dur-fast)"],
    [{ ease: "linear" }, "transition-timing-function:linear"],
    [{ columns: 3 }, "grid-template-columns:repeat(3,minmax(0,1fr))"],
    [{ columns: "auto 1fr" }, "grid-template-columns:auto 1fr"],
    [{ animation: "spin 1s linear infinite" }, "animation:ui-spin 1s linear infinite"],
    [{ content: "" }, ""],
    [{ content: "a\"b" }, 'content:"a\\"b"'],
    [{ content: "attr(data-x)" }, "content:attr(data-x)"],
    [{ userSelect: "none" }, "-webkit-user-select:none;user-select:none"],
    [{ "--row": "$accent" }, "--row:var(--ui-accent)"],
    [{ font: "Georgia, serif" }, "font-family:Georgia, serif"],
  ];
  for (const [object, want] of cases) {
    test(JSON.stringify(object), () => {
      const out = css(object);
      if (want === "") expect(out).toBe("\n".trimStart());
      else expect(out).toContain(`{${want}}`);
    });
  }
});

describe("shorthands", () => {
  test("write longhands, so that two of them can never overlap", () => {
    expect(names({ p: 4 })).toBe("x-pt-4 x-pb-4 x-ps-4 x-pe-4");
    expect(names({ size: "sm" })).toBe("x-w-sm x-h-sm");
    expect(names({ flex: 1 })).toBe("x-grow-1 x-shrink-1 x-basis-1");
    expect(css({ flex: 1 })).toContain("flex-basis:0%");
    expect(css({ text: "body" })).toContain("line-height:var(--ui-text-body-line)");
  });
  test("the specific one wins in an object, whatever the order", () => {
    const want = { pt: "4px", pb: "4px", ps: "2px", pe: "8px" };
    expect(declared({ p: 4, px: 8, ps: 2 })).toEqual(want);
    expect(declared({ ps: 2, px: 8, p: 4 })).toEqual(want);
    expect(declared({ px: 8, ps: 2, p: 4 })).toEqual(want);
  });
  test("the later object wins between objects", () => {
    expect(declared({ ps: 2 }, { p: 4 }).ps).toBe("4px");
    expect(declared({ truncate: true }, { overflow: "auto" })).toMatchObject({ overflowX: "auto", textOverflow: "ellipsis" });
  });
  test("every shorthand names longhands that exist", () => {
    for (const name of propertyNames()) expect(property(name)!.longhands.every((l) => l?.css.length)).toBe(true);
  });
});

describe("conditions", () => {
  test("the order in the source does not matter", () => {
    const a = { bg: { default: "control", hover: "accent", press: "well", dark: "raised" } };
    const b = { bg: { press: "well", dark: "raised", hover: "accent", default: "control" } };
    expect(css(a)).toBe(css(b));
    const at = (s: string) => css(a).indexOf(s);
    expect(at("x-bg-control")).toBeLessThan(at("bg\\:dark"));
    expect(at("bg\\:dark")).toBeLessThan(at("bg\\:hover"));
    expect(at("bg\\:hover")).toBeLessThan(at("bg\\:press"));
  });
  test("two together beat either one alone, and can be written both ways", () => {
    const a = css({ bg: { hover: { dark: "accent" } } });
    expect(a).toBe(css({ bg: { dark: { hover: "accent" } } }));
    const out = css({ bg: { hover: { default: "ink", dark: "accent" } } });
    expect(out.indexOf("bg\\:hover-ink")).toBeLessThan(out.indexOf("dark\\+hover"));
  });
  test("wider screens beat narrower ones, narrower limits beat wider ones", () => {
    const out = css({ w: { ">=1200": 1, md: 2, sm: 3, "<900": 4, "<500": 5 } });
    const order = [...out.matchAll(/@media \(width(\S+?)\)/g)].map((m) => m[1]);
    expect(order).toEqual(["<900px", "<500px", ">=640px", ">=768px", ">=1200px"]);
  });
  test("a value replaces the property, conditions alone are added", () => {
    const base = { bg: { default: "control", hover: "accent" } };
    expect(names(base, { bg: "well" })).toBe("x-bg-well");
    expect(names(base, { bg: { hover: "ink" } })).toBe("x-bg-control x-bg:hover-ink");
    expect(names(base, { bg: { default: undefined, press: "well" } })).toBe("x-bg-control x-bg:hover-accent x-bg:press-well");
    expect(names(base, { bg: { default: "ink", press: "well" } })).toBe("x-bg-ink x-bg:press-well");
  });
  test("nothing is written for undefined, null, false and empty text", () => {
    expect(names({ bg: undefined, color: null, w: false, h: "" })).toBe("");
  });
  test("containers", () => {
    expect(css({ container: true })).toContain("container-type:inline-size");
    expect(css({ w: { "@md": 4 } })).toContain("@container (width>=768px){");
  });
  test("pseudo elements go after the state", () => {
    expect(css({ "::before": { bg: { hover: "ink" } } })).toContain(")::before{background-color");
    expect(names({ bg: "ink", "::before": { bg: "accent" } })).toBe("x-bg-ink x-before.bg-accent");
  });
});

describe("wrong input says what is wrong", () => {
  const cases: [LooseObject, RegExp][] = [
    [{ bg: "acent" }, /no colour "acent"\. Did you mean "accent"/],
    [{ padding: 4 }, /no property "padding"\. Use "p"/],
    [{ dispaly: "flex" }, /Did you mean "display"/],
    [{ bg: { hoover: "ink" } }, /no condition "hoover"\. Did you mean "hover"/],
    [{ w: "12" }, /"12" has no unit/],
    [{ w: NaN }, /not a number/],
    [{ w: Infinity }, /not a number/],
    [{ bg: "#12" }, /hex digits/],
    [{ bg: 4 }, /cannot be the number/],
    [{ bg: "accent/140" }, /more than 100/],
    [{ bg: "linear-gradient(red, blue)" }, /backgroundImage/],
    [{ display: "block;color:red" }, /cannot contain ";"/],
    [{ display: "block}*{color:red" }, /cannot contain "}"/],
    [{ w: "calc(1px + (2px)" }, /missing a closing/],
    [{ w: "calc(1px))" }, /too many/],
    [{ font: '"Inter' }, /never closes/],
    [{ shadow: "/* x" }, /cannot contain/],
    [{ borderT: 2 }, /colour too/],
    [{ borderT: "2px" }, /no colour/],
    [{ borderT: "2px solid accent ink" }, /not a width/],
    [{ flex: "1 1 auto" }, /grow, shrink and basis/],
    [{ text: "bodi" }, /Did you mean "body"/],
    [{ shadow: "flaot" }, /no shadow token/],
    [{ animation: "spni 1s" }, /keyframes/],
    [{ shadow: "0 0 1px $acent" }, /no token "\$acent"/],
    [{ bg: { hover: { hover: "ink" } } }, /inside itself/],
    [{ bg: { hover: { dark: "ink" }, dark: { hover: "ink" } } }, /set twice/],
    [{ left: 0, start: 0 }, /reading direction/],
    [{ "::befor": { bg: "ink" } }, /no element/],
    [{ "::before": "ink" }, /takes an object/],
    [{ "--": 1 }, /not a name/],
    [{ bg: true }, /true is not a value/],
    [{ w: [1, 2] as unknown as string }, /cannot be a list/],
    [{ constructor: 1 }, /no property "constructor"/],
    [{ bg: "constructor" }, /no colour/],
    [{ text: "toString" }, /no text style/],
    [{ w: { toString: 1 } }, /no condition/],
  ];
  for (const [object, message] of cases) {
    test(Bun.inspect(object).replace(/\s+/g, " "), () => expect(() => css(object)).toThrow(message));
  }
});

test("app rules are stronger than base rules", () => {
  const [app] = resolve([{ bg: "ink" }], "app", defaultConfig);
  const [base] = resolve([{ bg: "ink" }], "base", defaultConfig);
  expect(app!.rule).toStartWith(".x-bg-ink:not(#_){");
  expect(base!.rule).toStartWith(".u-bg-ink.u-bg-ink{");
});

test("the same class never means two things", () => {
  const seen = new Map<string, string>();
  const values = ["1.5rem", "1_5rem", "1 5rem", "15rem", "calc(1px + 2px)", "calc(1px+2px)", "calc(1px - 2px)", 1.5, 15, "-1.5px", "50%", "50vh"];
  for (const v of values) {
    let a;
    try { [a] = resolve([{ w: v }], "app", defaultConfig); } catch { continue; }
    const css = wrapped(a!);
    expect(seen.get(a!.className) ?? css).toBe(css);
    seen.set(a!.className, css);
  }
  expect(seen.size).toBeGreaterThan(8);
});

describe("dyn reads a value as the compiler would", () => {
  const t = (name: string) => targets(name)[0]!;
  const check = (name: string, value: string | number) => {
    const target = t(name);
    if ("refuse" in target.dynamic) throw new Error("refused");
    return expect(dyn(value, target.dynamic.mode, "ui", target.dynamic.path)).toBe(target.css(value, defaultConfig));
  };
  test("the same text", () => {
    for (const v of ["accent", "accent/12", "ink-secondary", "#fff", "transparent", "currentColor", "rgb(1 2 3)", "var(--x)", "$ink"]) check("bg", v);
    for (const v of [4, 0, -4, 0.5, "sm", "2xl", "-sm", "50%", "1.5rem", "auto", "calc(1px + 2px)", "0", "calc($space-sm * 2)", "$width-hairline"]) check("ps", v);
    for (const v of ["sm", "none", "max-content", 12]) check("maxW", v);
    for (const v of ["popover", 3, "auto"]) check("z", v);
    for (const v of ["float", "none"]) check("shadow", v);
    for (const v of [0, 0.5, 1]) check("opacity", v);
    for (const v of ["flex", "inline-block"]) check("display", v);
    check("text", "body");
  });
  test("nothing stays nothing", () => {
    for (const v of [undefined, null, false, ""]) expect(dyn(v, 1, "ui", "space-")).toBeUndefined();
  });
});

test("a value that changes becomes a variable that is not inherited", () => {
  const made = dynamicAtom(targets("w")[0]!, conditionsOf(["@>=600", "hover"], defaultConfig), "app", defaultConfig);
  expect(made.variable).toBe("--x-w-inge600_hover");
  expect(print([made], defaultConfig)).toContain(`@property ${made.variable}{syntax:"*";inherits:false}`);
  expect(() => dynamicAtom(targets("border")[0]!, [], "app", defaultConfig)).toThrow(/known when the app is built/);
});

describe("merge", () => {
  test("the last one to set a property wins, other classes stay", () => {
    expect(merge({ className: "a x-bg-ink x-bg:hover-accent" }, { className: "x-bg-well b" }).className).toBe("a x-bg-well b");
    expect(merge({ className: "x-bg-ink x-bg:hover-accent" }, { className: "x-bg:hover-well" }).className).toBe("x-bg-ink x-bg:hover-well");
    expect(merge({ className: "u-bg-ink" }, { className: "x-bg-well" }).className).toBe("u-bg-ink x-bg-well");
    expect(merge({ className: "x-mt--4" }, { className: "x-mt-8" }).className).toBe("x-mt-8");
    expect(merge(false, undefined, { className: "a" }, null)).toEqual({ className: "a" });
    expect(merge({ className: "a", style: { top: 1 } }, { style: { left: 2 } }).style).toEqual({ top: 1, left: 2 });
  });
  test("refuses an object that was never compiled", () => {
    expect(() => merge({ px: 4 } as object)).toThrow(/never compiled/);
  });
  test("agrees with resolve", () => {
    const a = { bg: { default: "control", hover: "accent" }, p: 4 };
    const b = { bg: { press: "well" }, ps: 8 };
    const one = (o: LooseObject) => ({ className: names(o) });
    expect(merge(one(a), one(b)).className.split(" ").sort()).toEqual(names(a, b).split(" ").sort());
  });
});

describe("themes", () => {
  test("a theme of your own starts from its scheme", () => {
    const config = defineConfig({ prefix: "my", themes: { ocean: { scheme: "dark", color: { accent: "#0ff" } } } });
    const out = themeCss(config);
    expect(out).toContain('[data-theme="dark"],[data-theme="ocean"]{color-scheme:dark;--my-scheme:dark;');
    expect(out).toContain('[data-theme="ocean"]{--my-accent:#0ff;}');
    expect(print(resolve([{ bg: { dark: "accent" } }], "app", config), config)).toContain("@container style(--my-scheme:dark){");
  });
});

test("atoms are the same whatever order they arrive in", () => {
  const atoms = resolve([{ p: 4, bg: { default: "ink", hover: "accent", dark: "well" }, animation: "spin 1s" }], "app", defaultConfig);
  expect(print([...atoms].reverse(), defaultConfig)).toBe(print(atoms, defaultConfig));
  expect(atom(targets("bg")[0]!, [], "ink", "app", defaultConfig).className).toBe("x-bg-ink");
});
