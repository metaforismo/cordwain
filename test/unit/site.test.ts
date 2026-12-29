import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { indexOf, markdownOf, tokensOf } from "../../site/tools/markdown";
import { readPages, WORDS } from "../../site/tools/pages";

const pages = readPages(fileURLToPath(new URL("../..", import.meta.url)));
const words = await Promise.all(WORDS.map(async ([slug]) => [slug, await Bun.file(new URL(`../../site/words/${slug}.md`, import.meta.url)).text()] as const));

test("an agent can read the index and any page for little", () => {
  expect(tokensOf(indexOf(pages))).toBeLessThan(2000);
  const long = [...pages.map((p) => [p.slug, markdownOf(p)] as const), ...words].map(([slug, text]) => [slug, tokensOf(text)] as const).filter(([, n]) => n >= 1500);
  expect(long).toEqual([]);
});

test("the count is never lower than what a tokenizer finds in ordinary text", () => {
  expect(tokensOf("")).toBe(0);
  expect(tokensOf("One primary button on a screen says what comes next.")).toBeGreaterThanOrEqual(11);
  expect(tokensOf('variant="primary"')).toBeGreaterThanOrEqual(5);
});

test("every page says what the part is, when to use it, and what its props are", () => {
  expect(pages.filter((p) => !p.doc || !p.when || !p.reads || !p.yes.say || !p.no.say).map((p) => p.name)).toEqual([]);
  expect(pages.flatMap((p) => p.parts.flatMap((part) => part.props.filter((q) => !q.doc || !q.type).map((q) => `${part.name}.${q.name}`)))).toEqual([]);
  expect(new Set(pages.map((p) => p.slug)).size).toBe(pages.length);
});

test("the index leads to every page and to nothing else", () => {
  const links = [...indexOf(pages).matchAll(/\]\(([a-z-]+)\.md\)/g)].map((m) => m[1]!);
  expect(links.sort()).toEqual([...pages.map((p) => p.slug), ...WORDS.map(([slug]) => slug)].sort());
});

test("the props are the ones in the source", () => {
  const button = pages.find((p) => p.name === "Button")!.parts[0]!;
  expect(button.props.find((p) => p.name === "size")).toMatchObject({ type: '"sm" | "md" | "lg"', fallback: '"md"', required: false });
  expect(markdownOf(pages.find((p) => p.name === "Button")!)).toContain('| size? | `"sm" \\| "md" \\| "lg"` |');
});
