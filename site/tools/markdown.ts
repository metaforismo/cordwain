import type { PageData } from "./pages";
import { GROUPS, WORDS } from "./pages";

/** Too high rather than too low: every piece of four letters, and every sign, is counted as one. */
export const tokensOf = (text: string): number => (text.match(/[A-Za-z]{1,5}|\d{1,3}|[^\sA-Za-z\d]/g) ?? []).length;

const cell = (text: string) => text.replaceAll("|", "\\|").replace(/\s+/g, " ");
const fence = (code: string) => `\`\`\`tsx\n${code}\n\`\`\``;

/** The page as an agent reads it: the same words, the same code, the same props. */
export function markdownOf(page: PageData): string {
  const out = [`# ${page.name}`, page.doc, page.when, fence(page.code)];
  for (const part of page.parts) {
    out.push(`## Props of ${part.name}`);
    const also = part.also ? `It also takes everything a \`${part.also === "anchor" ? "a" : part.also}\` takes, and \`className\` and \`style\`.` : "It also takes `className` and `style`.";
    if (part.props.length) out.push(["| Prop | Type | |", "|:--|:--|:--|", ...part.props.map((p) => `| ${p.name}${p.required ? "" : "?"} | \`${cell(p.type)}\` | ${cell([p.doc, p.fallback && `Default \`${p.fallback}\`.`].filter(Boolean).join(" "))} |`)].join("\n"));
    out.push(also);
  }
  const types = new Map(page.parts.flatMap((p) => p.types.map((t) => [t.name, t.text] as const)));
  if (types.size) out.push("## Types", `\`\`\`ts\n${[...types].map(([name, text]) => `${name} = ${text}`).join("\n")}\n\`\`\``);
  if (page.keys.length) out.push("## Keys", page.keys.map(([k, does]) => `- \`${k}\`: ${does}`).join("\n"));
  out.push("## Screen readers", page.reads);
  out.push(`## Do`, page.yes.say, `## Do not`, page.no.say);
  return `${out.filter(Boolean).join("\n\n")}\n`;
}

export function indexOf(pages: readonly PageData[]): string {
  const first = (text: string) => /^.*?[.](?= |$)/.exec(text)?.[0] ?? text;
  return `# Cordwain

> React parts that look finished, and typed styles that compile to plain CSS. Each page below is one part: its example, props, keys, and what to avoid.

${WORDS.map(([slug, name, what]) => `- [${name}](${slug}.md): ${what}`).join("\n")}

${GROUPS.map(([, group]) => `## ${group}\n\n${pages.filter((p) => p.group === group).map((p) => `- [${p.name}](${p.slug}.md): ${first(p.doc)}`).join("\n")}`).join("\n\n")}
`;
}
