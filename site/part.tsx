import { useEffect, useState, type ComponentType } from "react";
import { CheckIcon, CrossIcon, Kbd, Link, Markdown, Segmented, style, Switch, Theme, VisuallyHidden } from "cordwain";
import data from "virtual:docs";
import type { PageData } from "./tools/pages";
import type { Page, Pages, Picture } from "./pages/type";

const FILES = import.meta.glob<{ pages: Pages }>("./pages/*.tsx");
const LOOKS = [{ value: "same", label: "Page" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "fair", label: "Fair" }, { value: "ledger", label: "Ledger" }] as const;

const Title = ({ children }: { readonly children: string }) => <h2 {...style({ m: 0, mb: 14, font: "display", text: "title" })}>{children}</h2>;
const Words = ({ children }: { readonly children: string }) => <Markdown {...style({ maxW: 640 })}>{children}</Markdown>;

/** The example on a bench, where it can be used, turned round and put into another theme. */
function Bench({ page }: { readonly page: Page }) {
  const [look, setLook] = useState<(typeof LOOKS)[number]["value"]>("same");
  const [rtl, setRtl] = useState(false);
  const Show = page.Show as ComponentType;
  const bench = (
    <div dir={rtl ? "rtl" : undefined} {...style({ display: "grid", placeItems: "center", minH: 220, minW: 0, px: { default: 16, md: 40 }, py: 44, bg: "base", color: "ink", text: "body", font: "ui" })}>
      <div {...style({ display: "grid", justifyItems: "center", w: "100%", minW: 0 })}><Show /></div>
    </div>
  );
  return (
    <section aria-label="Example" {...style({ position: "relative", minW: 0, bg: "raised", border: "edge line", r: "xl", overflow: "hidden" })}>
      <VisuallyHidden><h2>Example</h2></VisuallyHidden>
      {look === "same" ? bench : <Theme name={look}>{bench}</Theme>}
      <div {...style({ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gapX: 16, gapY: 8, px: 14, py: 10, borderT: "line" })}>
        <Segmented size="sm" label="Theme of the example" options={LOOKS} value={look} onChange={setLook} />
        <Switch checked={rtl} onChange={setRtl}>Right to left</Switch>
      </div>
    </section>
  );
}

/** A small picture of how to, or how not to. It cannot be used, only looked at. */
function Advice({ good, picture, say }: { readonly good: boolean; readonly picture: Picture; readonly say: string }) {
  const Show = picture.Show as ComponentType;
  return (
    <figure {...style({ m: 0, display: "grid", alignContent: "start", gap: 12, minW: 0 })}>
      <div inert {...style({ display: "grid", placeItems: "center", h: 190, p: 20, minW: 0, overflow: "hidden", bg: "raised", border: good ? "edge line" : "1px dashed line-control", r: "lg", text: "body" })}>
        <div {...style({ display: "grid", justifyItems: "center", w: "100%", maxW: 300, minW: 0 })}><Show /></div>
      </div>
      <figcaption {...style({ display: "grid", columns: "18px minmax(0, 1fr)", gap: 8 })}>
        <span {...style({ display: "grid", placeItems: "center", h: "$text-body-line", color: good ? "success" : "danger" })}>{good ? <CheckIcon label="Do" /> : <CrossIcon label="Do not" />}</span>
        <Markdown>{say}</Markdown>
      </figcaption>
    </figure>
  );
}

function Props({ page }: { readonly page: PageData }) {
  const types = new Map(page.parts.flatMap((p) => p.types.map((t) => [t.name, t.text] as const)));
  return (
    <section {...style({ display: "grid", gap: 28, minW: 0 })}>
      {page.parts.map((part) => (
        <div key={part.name} {...style({ minW: 0 })}>
          <Title>{`Props of ${part.name}`}</Title>
          {part.props.length > 0 && (
            <dl {...style({ m: 0 })}>
              {part.props.map((p) => (
                <div key={p.name} {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", sm: "190px minmax(0, 1fr)" }, gapX: 20, gapY: 2, py: 12, borderT: "line" })}>
                  <dt {...style({ minW: 0 })}><code {...style({ font: "code", fontSize: 13, fontWeight: 600 })}>{p.name}</code>{p.required && <span {...style({ ms: 8, text: "caption", color: "ink-tertiary" })}>needed</span>}</dt>
                  <dd {...style({ m: 0, minW: 0 })}>
                    {p.doc && <span {...style({ display: "block", textWrap: "pretty" })}>{p.doc}</span>}
                    <code {...style({ display: "block", mt: 3, font: "code", fontSize: 12, lineHeight: "18px", color: "ink-secondary", overflowWrap: "anywhere" })}>{p.type}{p.fallback && <span {...style({ color: "ink-tertiary" })}>{` = ${p.fallback}`}</span>}</code>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p {...style({ mt: 12, mb: 0, color: "ink-secondary" })}>{part.also ? `It also takes everything a ${part.also === "anchor" ? "link" : part.also} takes, and className and style.` : "It also takes className and style."}</p>
        </div>
      ))}
      {types.size > 0 && <Markdown {...style({ maxW: "none" })}>{`\`\`\`ts\n${[...types].map(([name, text]) => `${name} = ${text}`).join("\n")}\n\`\`\``}</Markdown>}
    </section>
  );
}

export default function Part({ slug }: { readonly slug: string }) {
  const at = data.findIndex((p) => p.slug === slug);
  const page = data[at]!;
  const [live, setLive] = useState<{ readonly slug: string; readonly page: Page } | null>(null);
  useEffect(() => {
    let here = true;
    void FILES[`./pages/${page.file}.tsx`]!().then(({ pages }) => here && setLive({ slug, page: pages[page.name]! }));
    return () => { here = false; };
  }, [slug, page]);
  const own = live?.slug === slug ? live.page : null;
  const [before, after] = [data[at - 1], data[at + 1]];
  return (
    <article {...style({ display: "grid", gap: 44, minW: 0 })}>
      <header>
        <h1 {...style({ m: 0, font: "display", text: "headline" })}>{page.name}</h1>
        <Markdown {...style({ mt: 10, maxW: 640, text: "reading", color: "ink-secondary" })}>{page.doc}</Markdown>
      </header>
      {own ? <Bench key={slug} page={own} /> : <div {...style({ minH: 304 })} />}
      <section><Title>When to use it</Title><Words>{page.when}</Words></section>
      <section {...style({ minW: 0 })}><Title>Code</Title><Markdown {...style({ maxW: "none" })}>{`\`\`\`tsx\n${page.code}\n\`\`\``}</Markdown></section>
      <section>
        <Title>Do and do not</Title>
        <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 24 })}>
          {own && <><Advice good picture={own.yes} say={page.yes.say} /><Advice good={false} picture={own.no} say={page.no.say} /></>}
        </div>
      </section>
      {page.keys.length > 0 && (
        <section>
          <Title>Keys</Title>
          <dl {...style({ m: 0, display: "grid", columns: "minmax(110px, auto) minmax(0, 1fr)", gapX: 20, gapY: 10, justifyContent: "start", alignItems: "baseline" })}>
            {page.keys.map(([keys, does]) => <div key={keys} {...style({ display: "contents" })}><dt>{/ to /.test(keys) ? <span {...style({ text: "label" })}>{keys}</span> : <Kbd keys={keys} />}</dt><dd {...style({ m: 0 })}><Markdown>{does}</Markdown></dd></div>)}
          </dl>
        </section>
      )}
      <section><Title>What a screen reader says</Title><Words>{page.reads}</Words></section>
      <Props page={page} />
      <footer {...style({ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 16, pt: 20, borderT: "line" })}>
        {before ? <Link href={`./${before.slug}.html`}>{before.name}</Link> : <span />}
        <Link quiet href={`./${page.slug}.md`}>This page as Markdown</Link>
        {after ? <Link href={`./${after.slug}.html`}>{after.name}</Link> : <span />}
      </footer>
    </article>
  );
}
