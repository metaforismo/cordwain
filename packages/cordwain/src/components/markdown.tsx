import { createElement, memo, useMemo, useRef, useState, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { piecesOfText, plain, readMarkdown, type Block, type Inline } from "../logic/markdown";
import { CheckIcon, CopyIcon } from "./icons";
import { IconButton } from "./icon-button";
import { ScrollArea } from "./layout";
import { Link } from "./link";
import { hidden } from "./look";

interface Drawing {
  /** Draws a block of code in your own way, with colours for example. */
  readonly code?: ((block: { readonly language: string; readonly text: string }) => ReactNode) | undefined;
  /** Shows pictures. Only for text you trust. */
  readonly images: boolean;
  /** Which heading a single # is in the page. */
  readonly level: number;
}
export interface MarkdownProps extends Classes, Partial<Drawing> {
  readonly children: string;
  /** More is coming. Half a sign is not shown, and a stitch stands where the text goes on. */
  readonly streaming?: boolean;
}

/**
 * Text as people and models write it. It never becomes HTML, links only lead to the web, to mail and to a phone, and a
 * picture is a link until you allow `images`, because the address of a picture can carry something out.
 */
export function Markdown({ children, streaming = false, code, images = false, level = 2, className, style }: MarkdownProps) {
  const pieces = useMemo(() => piecesOfText(children), [children]);
  return (
    <div aria-busy={streaming || undefined} {...baseStyle({ display: "grid", columns: "minmax(0, 1fr)", gap: 14, minW: 0, maxW: 680, text: "reading", color: "ink", overflowWrap: "anywhere" }, { className, style })}>
      {pieces.map((text, i) => <Piece key={i} text={text} open={streaming && i === pieces.length - 1} code={code} images={images} level={level} />)}
      {streaming && pieces.length === 0 && <p {...baseStyle({ m: 0 })}><Needle /></p>}
    </div>
  );
}
/** What is finished is not read again. Only the last piece changes. */
const Piece = memo(function Piece({ text, open, ...drawing }: { readonly text: string; readonly open: boolean } & Drawing) {
  return <Blocks of={useMemo(() => readMarkdown(text, { open }), [text, open])} open={open} drawing={drawing} />;
});

/** Where the text goes on: the next stitch. */
const Needle = () => <span aria-hidden="true" {...baseStyle({ display: "inline-block", w: 10, h: "$width-seam", ms: 4, bg: "thread", r: 1, verticalAlign: "baseline", animation: { default: "pulse 1.1s ease-in-out infinite", reduced: "none" } })} />;

const body = baseStyle({ m: 0, textWrap: "pretty" });
const HEADINGS = [
  baseStyle({ m: 0, mt: 8, font: "display", text: "title", fontSize: 24, lineHeight: 30, textWrap: "balance" }),
  baseStyle({ m: 0, mt: 8, font: "display", text: "title", textWrap: "balance" }),
  baseStyle({ m: 0, mt: 4, text: "reading", fontWeight: 640, lineHeight: 24 }),
  baseStyle({ m: 0, mt: 2, text: "strong", color: "ink-secondary" }),
];

function Blocks({ of, open, drawing, tight = false }: { readonly of: readonly Block[]; readonly open: boolean; readonly drawing: Drawing; readonly tight?: boolean }) {
  return of.map((b, i) => {
    const last = open && i === of.length - 1;
    const end = last && <Needle />;
    switch (b.is) {
      case "text":
        return tight ? <span key={i}><Words of={b.has} images={drawing.images} />{end}</span> : <p key={i} {...body}><Words of={b.has} images={drawing.images} />{end}</p>;
      case "heading":
        return createElement(`h${Math.min(6, b.level + drawing.level - 1)}`, { key: i, ...HEADINGS[Math.min(3, b.level - 1)]! }, <Words of={b.has} images={drawing.images} />, end);
      case "code":
        return drawing.code ? <div key={i} {...baseStyle({ minW: 0 })}>{drawing.code(b)}{end}</div> : <Code key={i} language={b.language} text={b.text} end={end} />;
      case "quote":
        return (
          <blockquote key={i} {...baseStyle({ display: "grid", columns: "minmax(0, 1fr)", gap: 10, m: 0, ps: 16, borderS: "2px solid $line-strong", color: "ink-secondary" })}>
            <Blocks of={b.has} open={last} drawing={drawing} />
          </blockquote>
        );
      case "list":
        return createElement(b.start === null ? "ul" : "ol", { key: i, ...(b.start !== null && b.start !== 1 && { start: b.start }), ...baseStyle({ display: "grid", columns: "minmax(0, 1fr)", gap: b.loose ? 10 : 4, m: 0, p: 0, listStyle: "none" }) }, b.items.map((item, n) => (
          <li key={n} {...baseStyle({ display: "grid", columns: "auto minmax(0, 1fr)", gap: 10 })}>
            {item.done !== null ? (
              <span {...baseStyle({ display: "grid", placeItems: "center", size: 16, my: 5, r: "xs", border: item.done ? "edge accent" : "edge line-control", bg: item.done ? { default: "accent", forcedColors: "overlay" } : "overlay", color: { default: "on-accent", forcedColors: "ink" } })}>{item.done && <CheckIcon size={13} />}<span {...hidden}>{item.done ? "Done: " : "To do: "}</span></span>
            ) : b.start === null ? (
              <span aria-hidden="true" {...baseStyle({ w: 5, h: 5, mx: 4, mt: "calc($text-reading-line / 2 - 2px)", r: "full", bg: "ink-tertiary", border: { default: 0, forcedColors: "3px solid ink" } })} />
            ) : (
              <span aria-hidden="true" {...baseStyle({ minW: 20, textAlign: "end", color: "ink-secondary", fontVariantNumeric: "tabular-nums" })}>{(b.start + n).toLocaleString()}.</span>
            )}
            <div {...baseStyle({ display: "grid", columns: "minmax(0, 1fr)", gap: b.loose ? 10 : 4, minW: 0 })}>
              <Blocks of={item.has} open={last && n === b.items.length - 1} drawing={drawing} tight={!b.loose} />
            </div>
          </li>
        )));
      case "table":
        return (
          <ScrollArea key={i} sideways label="Table">
            <table {...baseStyle({ w: "100%", borderCollapse: "collapse", text: "body", fontVariantNumeric: "tabular-nums" })}>
              <thead><tr>{b.head.map((h, n) => <th key={n} scope="col" {...baseStyle({ px: 12, py: 7, text: "label", color: "ink-secondary", textAlign: b.align[n]!, verticalAlign: "bottom", borderB: "line-strong" })}><Words of={h} images={drawing.images} /></th>)}</tr></thead>
              <tbody>{b.rows.map((r, m) => <tr key={m}>{r.map((c, n) => <td key={n} {...baseStyle({ px: 12, py: 8, textAlign: b.align[n]!, verticalAlign: "top", borderB: "line" })}><Words of={c} images={drawing.images} /></td>)}</tr>)}</tbody>
            </table>
          </ScrollArea>
        );
      case "rule":
        return <hr key={i} {...baseStyle({ w: "100%", h: 0, my: 6, mx: 0, border: 0, borderT: "line-strong" })} />;
    }
  });
}

function Words({ of, images }: { readonly of: readonly Inline[]; readonly images: boolean }): ReactNode {
  return of.map((p, i) => {
    if (typeof p === "string") return p;
    switch (p.is) {
      case "strong":
        return <strong key={i} {...baseStyle({ fontWeight: 650 })}><Words of={p.has} images={images} /></strong>;
      case "em":
        return <em key={i}><Words of={p.has} images={images} /></em>;
      case "del":
        return <del key={i} {...baseStyle({ color: "ink-secondary" })}><Words of={p.has} images={images} /></del>;
      case "code":
        return <code key={i} {...baseStyle({ px: 5, py: 1, r: "xs", bg: "control", font: "code", lineHeight: 1, fontSize: ".86em", border: { default: 0, forcedColors: "1px solid ink" } })}>{p.text}</code>;
      case "link":
        return <Link key={i} href={p.href} external={/^https?:/i.test(p.href)}><Words of={p.has} images={images} /></Link>;
      case "image":
        return images && !/^(mailto|tel|sms):/i.test(p.src) ? <img key={i} src={p.src} alt={p.alt} loading="lazy" {...baseStyle({ display: "block", maxW: "100%", h: "auto", r: "md", my: 4 })} /> : <Link key={i} href={p.src} external={/^https?:/i.test(p.src)}>{p.alt || plain([p.src])}</Link>;
      case "break":
        return <br key={i} />;
    }
  });
}

function Code({ language, text, end }: { readonly language: string; readonly text: string; readonly end: ReactNode }) {
  const [said, setSaid] = useState<"" | "Copied" | "Could not copy">("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copy = async () => {
    // Without https there is no clipboard at all.
    const is = await Promise.resolve(navigator.clipboard?.writeText(text)).then(() => (navigator.clipboard ? "Copied" : "Could not copy") as "Copied" | "Could not copy", () => "Could not copy" as const);
    setSaid(is);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(""), 1600);
  };
  return (
    <figure {...baseStyle({ m: 0, minW: 0, r: "md", bg: "well", shadow: "groove", border: "edge line", overflow: "hidden" })}>
      <figcaption {...baseStyle({ display: "flex", alignItems: "center", gap: 8, ps: 14, pe: 5, pt: 4, minH: 32, text: "caption", color: "ink-secondary" })}>
        <span {...baseStyle({ grow: 1 })}>{language || "Text"}</span>
        <span role="status">{said}</span>
        <IconButton size="sm" label="Copy" tooltip={false} onClick={() => void copy()}>{said === "Copied" ? <CheckIcon /> : <CopyIcon />}</IconButton>
      </figcaption>
      {/* Code reads from left to right in every language. */}
      <ScrollArea dir="ltr" sideways label={language ? `Code, ${language}` : "Code"}>
        <pre {...baseStyle({ m: 0, px: 14, pt: 2, pb: 14, font: "code", fontSize: 13, lineHeight: 20, whiteSpace: "pre", tabSize: 2, overflowWrap: "normal" })}><code {...baseStyle({ font: "inherit" })}>{text}</code>{end}</pre>
      </ScrollArea>
    </figure>
  );
}
