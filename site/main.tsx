import { lazy, StrictMode, Suspense, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Anchor, Button, CommandPalette, Kbd, Link, Markdown, Menu, NavigationMenu, SearchIcon, setTheme, Sheet, style, Toaster, useTheme, type Command } from "cordwain";
import index from "virtual:docs-index";
import motion from "./words/motion.md?raw";
import start from "./words/start.md?raw";
import themes from "./words/themes.md?raw";

const Front = lazy(() => import("./front/front"));
const Looks = lazy(() => import("./front/looks").then((m) => ({ default: m.Looks })));
const Throw = lazy(() => import("./front/throw").then((m) => ({ default: m.Throw })));
const Part = lazy(() => import("./part"));
const WORDS: Readonly<Record<string, string>> = { start, themes, motion };
/** What can be tried on a page of words, after its first lines. */
const LIVE: Readonly<Record<string, ReactNode>> = { themes: <Looks />, motion: <Throw /> };
const PAGES = index.groups.flatMap((g) => g.pages.map((p) => ({ ...p, group: g.name })));
const LOOKS = [["system", "Follow the device"], ["light", "Light"], ["dark", "Dark"], ["fair", "Fair, a loud one"], ["ledger", "Ledger, a severe one"]] as const;
const here = () => /([a-z-]+)\.html$/.exec(location.pathname)?.[1] ?? "";

/** The address without a load. Links are plain links, so they also work in a new tab and without this. */
function usePage(): readonly [string, (slug: string) => void] {
  const [slug, setSlug] = useState(here);
  const go = (to: string) => {
    history.pushState(null, "", to ? `./${to}.html` : "./");
    setSlug(to);
    scrollTo(0, 0);
  };
  useEffect(() => {
    const back = () => setSlug(here());
    const press = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      const to = /^\.\/(?:([a-z-]+)\.html)?$/.exec(link?.getAttribute("href") ?? "");
      if (!to || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(to[1] ?? "");
    };
    addEventListener("popstate", back);
    addEventListener("click", press);
    return () => {
      removeEventListener("popstate", back);
      removeEventListener("click", press);
    };
  }, []);
  return [slug, go];
}

const Rail = ({ slug }: { readonly slug: string }) => (
  <nav aria-label="Parts" {...style({ display: "grid", gap: 22 })}>
    {index.groups.map((g) => (
      <div key={g.name}>
        <h2 {...style({ m: 0, mb: 4, px: 12, text: "label", color: "ink" })}>{g.name}</h2>
        <NavigationMenu label={g.name} side items={g.pages.map((p) => ({ label: p.name, href: `./${p.slug}.html`, current: p.slug === slug }))} />
      </div>
    ))}
  </nav>
);

function Reading({ slug, title }: { readonly slug: string; readonly title: string }) {
  const [first = "", ...rest] = WORDS[slug]!.replace(/^# .*\n+/, "").split(/^(?=## )/m);
  return (
    <article {...style({ display: "grid", gap: 36, minW: 0 })}>
      <header><h1 {...style({ m: 0, mb: 10, font: "display", text: "headline" })}>{title}</h1><Markdown {...style({ text: "reading", maxW: 700 })}>{first}</Markdown></header>
      {LIVE[slug]}
      <Markdown level={1} {...style({ text: "reading", maxW: 700 })}>{rest.join("")}</Markdown>
    </article>
  );
}

/** Every part by what it is for. Words, not a wall of samples. */
const All = () => (
  <article {...style({ display: "grid", gap: 40 })}>
    <h1 {...style({ m: 0, font: "display", text: "headline" })}>All parts</h1>
    {index.groups.map((g) => (
      <section key={g.name} {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", md: "170px minmax(0, 1fr)" }, gap: 16, pt: 20, borderT: "line" })}>
        <h2 {...style({ m: 0, font: "display", text: "title" })}>{g.name}</h2>
        <dl {...style({ m: 0, display: "grid", gap: 14 })}>
          {g.pages.map((p) => <div key={p.slug} {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", sm: "160px minmax(0, 1fr)" }, gap: { default: 2, sm: 16 }, alignItems: "baseline" })}><dt><Link href={`./${p.slug}.html`}>{p.name}</Link></dt><dd {...style({ m: 0, color: "ink-secondary", textWrap: "pretty" })}><Markdown>{p.doc}</Markdown></dd></div>)}
        </dl>
      </section>
    ))}
  </article>
);

const Missing = ({ slug }: { readonly slug: string }) => (
  <article>
    <h1 {...style({ m: 0, mb: 10, font: "display", text: "headline" })}>There is no page {slug}</h1>
    <p {...style({ m: 0, text: "reading", maxW: 640 })}>It may have another name. <Link href="./parts.html">All parts</Link> has every one of them.</p>
  </article>
);

function Site() {
  const [slug, go] = usePage();
  const [finding, setFinding] = useState(false);
  const [list, setList] = useState(false);
  const theme = useTheme();
  // On the window: before anything is pressed the focus is on the page itself, which is outside of this.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      setFinding(true);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
  const page = PAGES.find((p) => p.slug === slug);
  const word = index.words.find(([s]) => s === slug);
  useEffect(() => {
    document.title = page ? `${page.name} in Cordwain` : word ? `${word[1]} in Cordwain` : slug === "parts" ? "All parts of Cordwain" : slug === "" || slug === "index" ? "Cordwain" : "No such page in Cordwain";
    setList(false);
  }, [slug, page, word]);
  const commands: Command[] = [
    ...PAGES.map((p) => ({ id: p.slug, label: p.name, group: p.group, keywords: p.doc, run: () => go(p.slug) })),
    ...index.words.map(([s, name, what]) => ({ id: s, label: name, group: "Reading", keywords: what, run: () => go(s) })),
    ...LOOKS.map(([name, label]) => ({ id: `look-${name}`, label, group: "Theme", run: () => setTheme(name) })),
  ];
  const side = (children: ReactNode) => (
    <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", lg: "210px minmax(0, 860px)" }, gap: 56, maxW: 1240, mx: "auto", px: { default: 16, md: 32 }, pt: 36, pb: 96 })}>
      <div {...style({ display: { default: "none", lg: "block" }, position: "sticky", top: 90, h: "calc(100dvh - 90px)", overflowY: "auto", pb: 40, overscrollBehavior: "contain" })}><Rail slug={slug} /></div>
      <main {...style({ minW: 0 })}>
        <div {...style({ display: { default: "block", lg: "none" }, mb: 24 })}><Button onClick={() => setList(true)}>All parts</Button></div>
        {children}
      </main>
      <Sheet open={list} onClose={() => setList(false)} title="All parts" stops={[0.6, 1]}><Rail slug={slug} /></Sheet>
    </div>
  );
  return (
    <div>
      <header {...style({ position: "sticky", top: 0, z: "pane", bg: "base", borderB: "line" })}>
        <div {...style({ display: "flex", alignItems: "center", gap: { default: 8, md: 20 }, maxW: 1240, mx: "auto", px: { default: 16, md: 32 }, h: 58 })}>
          <Anchor href="./" {...style({ font: "display", fontSize: 21, fontWeight: 600, color: "ink", textDecoration: "none", me: "auto" })}>Cordwain</Anchor>
          <span {...style({ display: { default: "none", md: "contents" } })}><Link quiet href="./start.html">Start</Link><Link quiet href="./parts.html">Parts</Link><Link quiet href="./themes.html">Themes</Link><Link quiet href="./motion.html">Motion</Link></span>
          <Button size="sm" icon={<SearchIcon />} onClick={() => setFinding(true)}>Find <span {...style({ display: { default: "none", sm: "inline" }, ms: 6 })}><Kbd keys="Mod K" plain /></span></Button>
          <Menu items={LOOKS.map(([name, label]) => ({ label, checked: theme === name, onSelect: () => setTheme(name) }))} trigger={(p) => <Button {...p} size="sm" variant="quiet">Theme</Button>} />
        </div>
      </header>
      <Suspense fallback={<div {...style({ minH: "100dvh" })} />}>
        {page ? side(<Part slug={slug} />) : word ? side(<Reading key={slug} slug={slug} title={word[1]} />) : slug === "parts" ? side(<All />) : slug === "" || slug === "index" ? <Front /> : side(<Missing slug={slug} />)}
      </Suspense>
      <CommandPalette open={finding} onClose={() => setFinding(false)} commands={commands} placeholder="A part, a page, a theme" />
      <Toaster />
    </div>
  );
}

// The camera in test/browser finds things with this.
Object.assign(window, { findOne: (what: string) => document.querySelector(what.replace(/^css:/, "")) });
createRoot(document.getElementById("root")!).render(<StrictMode><Site /></StrictMode>);
