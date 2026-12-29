import { describe, expect, test } from "bun:test";
import { defaultConfig } from "../style/config";
import { convert } from "./convert";
import { tokenFinder } from "./tokens";

const css = ":root{--ls-ink:#151E1D;--ls-surface-well:#DFE4E4;--ls-radius-sm:6px;--ls-hairline:1px;--ls-line:rgb(21 30 29 / .14);--ls-accent:#123456;--ls-dur-fast:140ms}[data-theme=dark]{--ls-ink:#ECF1F1;--ls-surface-well:#070B0B;--ls-line:rgb(236 241 241 / .12)}";
const options = { config: { ...defaultConfig, width: { hairline: "1px" } }, from: "ui", tokenOf: tokenFinder(css, "ls", defaultConfig) };
const run = (jsx: string) => convert(`const x = ${jsx};`, "a.tsx", options);
const becomes = (jsx: string) => run(jsx).code.split("\n").at(-1)!.replace(/^const x = |;$/g, "");
const why = (jsx: string) => run(jsx).left[0]?.why;

describe("codemod", () => {
  const cases: readonly [string, string][] = [
    [`<p style={{ margin: 0, fontSize: 12 }} />`, `<p {...style({ m: 0, fontSize: 12 })} />`],
    [`<p style={{ padding: "0 12px", color: "var(--ls-ink)" }}>a</p>`, `<p {...style({ py: 0, px: 12, color: "ink" })}>a</p>`],
    [`<p className="a" style={{ margin: "1px 2px 3px" }} />`, `<p {...style({ mt: 1, mx: 2, mb: 3 }, { className: "a" })} />`],
    [`<p style={{ background: "var(--ls-surface-well)", borderRadius: "var(--ls-radius-sm)" }} />`, `<p {...style({ bg: "well", r: "sm" })} />`],
    [`<p style={{ color: on ? "var(--ls-ink)" : "red()" }} />`, `<p {...style({ color: on ? "ink" : "red()" })} />`],
    [`<p style={{ width: w, lineHeight: 1.5 }} />`, `<p {...style({ w: w, lineHeight: "1.5" })} />`],
    [`<p style={{ flex: "1 1 280px", border: "var(--ls-hairline) solid var(--ls-line)" }} />`, `<p {...style({ grow: 1, shrink: 1, basis: 280, border: "$ls line" })} />`],
    [`<p style={{ transition: "opacity var(--ls-dur-fast) ease, color var(--ls-dur-fast) ease" }} />`, `<p {...style({ transition: "opacity, color", duration: "fast", ease: "ease" })} />`],
    [`<p style={{ gridTemplateColumns: "1fr 1fr", borderCollapse: "collapse" }} />`, `<p {...style({ columns: "1fr 1fr", borderCollapse: "collapse" })} />`],
    [`<p style={{ gap: "4px 8px", "--mine": 3 }} />`, `<p {...style({ gapY: 4, gapX: 8, "--mine": 3 })} />`],
  ];
  for (const [from, to] of cases) test(from, () => expect(becomes(from)).toBe(to.replace('"$ls line"', '"line"')));

  test("a variable with another value keeps its name", () => expect(becomes(`<p style={{ color: "var(--ls-accent)" }} />`)).toBe(`<p {...style({ color: "var(--ls-accent)" })} />`));

  const alone: readonly [string, RegExp][] = [
    [`<Card style={{ margin: 0 }} />`, /component/],
    [`<p style={base} />`, /somewhere else/],
    [`<p style={{ ...base, margin: 0 }} />`, /spreads another/],
    [`<p {...rest} style={{ margin: 0 }} />`, /spreads properties/],
    [`<p style={{ paddingLeft: 4, padding: 8 }} />`, /takes it back/],
    [`<p style={{ padding: big ? "1px 2px" : 3 }} />`, /depend/],
    [`<p style={{ lineHeight: n }} />`, /worked out/],
    [`<p style={{ background: on ? "red()" : fill }} />`, /may be a gradient/],
    [`<p style={{ background: shown?.css ?? "none" }} />`, /may be a gradient/],
    [`<p style={{ lineHeight: n || 1 }} />`, /worked out/],
    [`<p style={{ border: line }} />`, /known when/],
    [`<p style={{ transition: "opacity 1s, color 2s" }} />`, /different times/],
    [`<p style={{ WebkitLineClamp: 2 }} />`, /no WebkitLineClamp/],
    [`<p style={{ [name]: 2 }} />`, /worked out/],
    [`<p style={{ background: "linear-gradient(red, blue)" }} />`, /backgroundImage/],
  ];
  for (const [jsx, reason] of alone) test(`left alone: ${jsx}`, () => {
    expect(why(jsx)).toMatch(reason);
    expect(run(jsx).code).toBe(`const x = ${jsx};`);
  });

  test("the import goes after a directive", () => {
    expect(convert(`"use client";\nexport const x = <p style={{ margin: 0 }} />;`, "a.tsx", options).code.split("\n")[1]).toBe(`import { style } from "ui";`);
  });
  test("imports once, under another name when `style` is taken, and changes nothing the second time", () => {
    const first = convert(`"use client";\nimport a from "a";\nconst f = (style: string) => <p style={{ margin: 0 }}>{style}</p>;\n`, "a.tsx", options);
    expect(first.code).toBe(`"use client";\nimport a from "a";\nimport { style as css } from "ui";\nconst f = (style: string) => <p {...css({ m: 0 })}>{style}</p>;\n`);
    expect(convert(first.code, "a.tsx", options)).toMatchObject({ code: first.code, done: 0 });
  });
});
