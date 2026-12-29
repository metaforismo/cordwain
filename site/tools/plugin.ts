import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { indexOf, markdownOf } from "./markdown";
import { GROUPS, readPages, WORDS, type PageData } from "./pages";

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Gives the site its pages, and puts each of them beside itself as Markdown. */
export function docs(root: string): Plugin {
  let known: readonly PageData[] | null = null;
  const pages = () => (known ??= readPages(root));
  const words = (slug: string) => readFileSync(resolve(root, `site/words/${slug}.md`), "utf8");
  const file = (name: string): string | null => {
    if (name === "llms.txt") return indexOf(pages());
    const slug = /^([a-z-]+)\.md$/.exec(name)?.[1];
    if (!slug) return null;
    if (WORDS.some(([s]) => s === slug)) return words(slug);
    const page = pages().find((p) => p.slug === slug);
    return page ? markdownOf(page) : null;
  };
  const head = (html: string, slug: string, title: string, about: string, text = `${slug}.md`) => html.replace(/<title>[^<]*<\/title>/, `<title>${escape(title)} in Cordwain</title>\n    <meta name="description" content="${escape(about)}" />\n    <link rel="alternate" type="text/markdown" href="./${text}" />`);
  const all = () => [...WORDS.map(([slug, name, what]) => ({ slug, name, about: what as string })), ...pages().map((p) => ({ slug: p.slug, name: p.name, about: p.doc }))];

  // Has no Markdown of its own: for whoever reads that, llms.txt is this page.
  const list = { slug: "parts", name: "All parts", about: "Every part of Cordwain by what it is for" };

  return {
    name: "cordwain-docs",
    resolveId: (id) => (id === "virtual:docs" || id === "virtual:docs-index" ? `\0${id}` : null),
    load(id) {
      if (id === "\0virtual:docs-index") return `export default ${JSON.stringify({ groups: GROUPS.map(([file, name]) => ({ file, name, pages: pages().filter((p) => p.file === file).map((p) => ({ name: p.name, slug: p.slug, doc: p.doc })) })), words: WORDS })}`;
      if (id === "\0virtual:docs") return `export default ${JSON.stringify(pages())}`;
      return null;
    },
    handleHotUpdate({ file: changed, server }) {
      if (!/site\/pages\/|src\/components\//.test(changed)) return;
      known = null;
      for (const id of ["\0virtual:docs", "\0virtual:docs-index"]) {
        const module = server.moduleGraph.getModuleById(id);
        if (module) server.moduleGraph.invalidateModule(module);
      }
    },
    configureServer(server) {
      server.middlewares.use((incoming, response, next) => {
        const request = incoming as typeof incoming & { url?: string };
        const name = (request.url ?? "").split("?")[0]!.slice(1);
        const text = file(name);
        if (text !== null) {
          response.setHeader("content-type", `text/${name.endsWith(".md") ? "markdown" : "plain"}; charset=utf-8`);
          response.end(text);
          return;
        }
        const slug = /^([a-z-]+)\.html$/.exec(name)?.[1];
        if (slug && slug !== "index" && [list, ...all()].some((p) => p.slug === slug)) request.url = "/index.html";
        next();
      });
    },
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const html = bundle["index.html"];
        if (html?.type !== "asset") return this.error("The site has no index.html to make its pages from.");
        this.emitFile({ type: "asset", fileName: "llms.txt", source: file("llms.txt")! });
        this.emitFile({ type: "asset", fileName: `${list.slug}.html`, source: head(String(html.source), list.slug, list.name, list.about, "llms.txt") });
        for (const { slug, name, about } of all()) {
          this.emitFile({ type: "asset", fileName: `${slug}.md`, source: file(`${slug}.md`)! });
          this.emitFile({ type: "asset", fileName: `${slug}.html`, source: head(String(html.source), slug, name, about) });
        }
        return undefined;
      },
    },
  };
}
