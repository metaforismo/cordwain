import { expect, test } from "bun:test";
import { piecesOfText, plain, readInline, readMarkdown, safeHref, type Block } from "./markdown";

const strong = (...has: never[] | string[]) => ({ is: "strong" as const, has });
const em = (...has: string[]) => ({ is: "em" as const, has });

test("emphasis, code, links and breaks", () => {
  expect(readInline("a **b** *c* ~~d~~ `e`")).toEqual(["a ", strong("b"), " ", em("c"), " ", { is: "del", has: ["d"] }, " ", { is: "code", text: "e" }]);
  expect(readInline("***both***")).toEqual([{ is: "em", has: [strong("both")] }]);
  expect(readInline("**a *b* c**")).toEqual([{ is: "strong", has: ["a ", em("b"), " c"] }]);
  expect(readInline("[a **b**](https://x.example/(1) \"t\")!")).toEqual([{ is: "link", href: "https://x.example/(1)", has: ["a ", strong("b")] }, "!"]);
  expect(readInline("one  \ntwo\nthree<br>four")).toEqual(["one", { is: "break" }, "two\nthree", { is: "break" }, "four"]);
  expect(readInline("`` a`b ``")).toEqual([{ is: "code", text: "a`b" }]);
  expect(readInline("see https://x.example/a_b_c.")).toEqual(["see ", { is: "link", href: "https://x.example/a_b_c", has: ["x.example/a_b_c"] }, "."]);
});
test("signs that are only signs stay", () => {
  for (const text of ["2 * 3 * 4", "snake_case_name", "a ** b", "[ ] and ]", "5 < 6 > 4", "100 ~ 200", "`open", "**open", "[a] (b)", "!", "a\\b"]) expect(readInline(text)).toEqual([text]);
  expect(readInline("\\*no\\* &amp; &lt;b&gt; &copy;")).toEqual(["*no* & <b> &copy;"]);
});
test("nothing in it can run or become an element", () => {
  expect(readInline("<script>alert(1)</script><img src=x onerror=alert(1)>")).toEqual(["<script>alert(1)</script><img src=x onerror=alert(1)>"]);
  for (const href of ["javascript:alert(1)", "JaVa\tScript:alert(1)", " \u0001javascript:x", "data:text/html,x", "vbscript:x", "file:///etc/passwd", "blob:x"]) {
    expect(safeHref(href)).toBeNull();
    expect(readInline(`[go](<${href}>)`)).toEqual(["go"]);
  }
  expect([safeHref("/a:b"), safeHref("?q=a:b"), safeHref("page.html"), safeHref("#top"), safeHref("mailto:a@b.example")]).toEqual(["/a:b", "?q=a:b", "page.html", "#top", "mailto:a@b.example"]);
  expect(readInline("![x](javascript:y)")).toEqual(["x"]);
});
test("blocks", () => {
  const all = readMarkdown("# One #\ntext\nmore\n\n- a\n  - b\n- [x] c\n\n1) d\n\n> q\n> - r\n\n---\n```ts\nif (a) {\n  b\n}\n```\n| a | b |\n|:--|--:|\n| 1 | `x|y` \\| z |");
  expect(all.map((b) => b.is)).toEqual(["heading", "text", "list", "list", "quote", "rule", "code", "table"]);
  expect(all[2]).toEqual({ is: "list", start: null, loose: false, items: [
    { done: null, has: [{ is: "text", has: ["a"] }, { is: "list", start: null, loose: false, items: [{ done: null, has: [{ is: "text", has: ["b"] }] }] }] },
    { done: true, has: [{ is: "text", has: ["c"] }] },
  ] });
  expect(all[6]).toEqual({ is: "code", language: "ts", text: "if (a) {\n  b\n}" });
  expect(all[7]).toMatchObject({ align: ["start", "end"], rows: [[["1"], [{ is: "code", text: "x|y" }, " | z"]]] });
  expect(readMarkdown("1. a\n\n   more\n2. b")).toMatchObject([{ start: 1, loose: true, items: [{ has: [{ is: "text" }, { is: "text" }] }, {}] }]);
});
test("cut into pieces it says the same as whole", () => {
  const source = "# A\n\ntext\n\n- a\n\n  still a\n- b\n\n```\none\n\ntwo\n```\nafter\n\n1. x\n   ```\n   in\n\n   list\n   ```\n2. y\n\n\n> q\n\n| a |\n|---|\n| b |\n";
  const pieces = piecesOfText(source);
  expect(pieces.length).toBe(8);
  expect(pieces.flatMap((p) => readMarkdown(p))).toEqual([...readMarkdown(source)]);
});
test("while it is coming, no half sign is seen", () => {
  const source = "Use **bold words** and `code`, or [a link](https://x.example/long/path) and *more*. ~~No~~.\n\n| Name | Price |\n|---|--:|\n| Derby | 400 |\n\n```js\nlet a = 1;\n```\n";
  const words = (blocks: readonly Block[]): string => blocks.map((b) => (b.is === "code" ? b.text : b.is === "table" ? [...b.head, ...b.rows.flat()].map(plain).join(" ") : b.is === "text" ? plain(b.has) : "")).join("\n");
  for (let n = 1; n <= source.length; n++) {
    const pieces = piecesOfText(source.slice(0, n));
    const seen = words(pieces.flatMap((p, i) => readMarkdown(p, { open: i === pieces.length - 1 })));
    expect(seen.replace("```", "")).not.toMatch(/\*|~~|\]|\(h|\|/);
  }
  expect(readInline("a **b*", true)).toEqual(["a ", strong("b")]);
  expect(readInline("a [b", true)).toEqual(["a b"]);
  expect(readInline("a **b *c", true)).toEqual(["a ", { is: "strong", has: ["b ", em("c")] }]);
});
test("text made to be slow is not", () => {
  const n = 50_000;
  for (const text of ["*".repeat(n), "*a ".repeat(n), "_a*".repeat(n), "[".repeat(n), "[a](".repeat(n), "`a``".repeat(n), "> ".repeat(n), "- ".repeat(n), "|".repeat(n) + "\n" + "|-".repeat(n), "https://".repeat(n), "\\".repeat(n), "![".repeat(n) + "](b)".repeat(n), "<br".repeat(n), "   ".repeat(n) + "x", ("`".repeat(300) + " ").repeat(200)]) {
    const began = performance.now();
    piecesOfText(text).forEach((p) => readMarkdown(p, { open: true }));
    readMarkdown(text);
    const took = performance.now() - began;
    if (took > 1500) throw new Error(`${text.slice(0, 12)} took ${Math.round(took)} ms`);
  }
});
