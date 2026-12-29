/**
 * Markdown as people and models write it: headings, lists, tasks, quotes, code, tables, links, emphasis.
 * It gives back plain data and never HTML, so nothing written in it can become an element of its own. Tags are text.
 * Left out on purpose: indented code, headings by underlining and links by reference, which mostly appear by mistake.
 */
export type Inline =
  | string
  | { readonly is: "strong" | "em" | "del"; readonly has: readonly Inline[] }
  | { readonly is: "code"; readonly text: string }
  | { readonly is: "link"; readonly href: string; readonly has: readonly Inline[] }
  | { readonly is: "image"; readonly src: string; readonly alt: string }
  | { readonly is: "break" };
export type Align = "start" | "center" | "end";
export interface ListItem {
  /** For a task: done or not. */
  readonly done: boolean | null;
  readonly has: readonly Block[];
}
export type Block =
  | { readonly is: "text"; readonly has: readonly Inline[] }
  | { readonly is: "heading"; readonly level: number; readonly has: readonly Inline[] }
  | { readonly is: "code"; readonly language: string; readonly text: string }
  | { readonly is: "quote"; readonly has: readonly Block[] }
  | { readonly is: "list"; readonly start: number | null; readonly loose: boolean; readonly items: readonly ListItem[] }
  | { readonly is: "table"; readonly align: readonly Align[]; readonly head: readonly (readonly Inline[])[]; readonly rows: readonly (readonly (readonly Inline[])[])[] }
  | { readonly is: "rule" };

/** Quotes in quotes and lists in lists go this deep. Below, they are text. */
const DEEPEST = 12;
const LONGEST_LINK = 2048;

const FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*([^`]*)$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const HEADING = /^ {0,3}(#{1,6})(?=[ \t]|$)/;
const MARKER = /^( {0,3})([-*+]|\d{1,9}[.)])(?=[ \t]|$)/;
const QUOTE = /^ {0,3}> ?/;
const isBlank = (line: string) => line.trim() === "";
const indent = (line: string) => line.length - line.trimStart().length;

/** Where a link may lead. Everything else, `javascript:` before all, stays words. */
export function safeHref(href: string): string | null {
  // Browsers skip these inside an address, so they could hide what it begins with.
  // eslint-disable-next-line no-control-regex
  const clean = href.replace(/[\u0000-\u0020\u007f]/g, "");
  if (!clean) return null;
  if (/^(https?|mailto|tel|sms):/i.test(clean)) return clean;
  return /^[^/?#]*:/.test(clean) ? null : clean;
}

/** The text in pieces that do not depend on each other. While more is coming, only the last one changes. */
export function piecesOfText(source: string): readonly string[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let now: string[] = [];
  let fence: string | null = null;
  let list = false;
  const cut = () => {
    while (now.length && isBlank(now.at(-1)!)) now.pop();
    if (now.length) out.push(now.join("\n"));
    now = [];
    list = false;
  };
  for (const line of lines) {
    if (fence !== null) {
      now.push(line);
      if (closes(line, fence)) {
        fence = null;
        if (!list) cut();
      }
      continue;
    }
    const opens = FENCE.exec(list ? line.trimStart() : line);
    // After an empty line a list goes on with what is set in, or with one more of its kind.
    const after = now.length > 0 && isBlank(now.at(-1)!);
    if (after && !isBlank(line) && !(list && (indent(line) >= 2 || (MARKER.test(line) && !RULE.test(line))))) cut();
    if (opens && !(list && indent(line) >= 2)) cut();
    if (!now.length && isBlank(line)) continue;
    if (!now.length && MARKER.test(line) && !RULE.test(line)) list = true;
    now.push(line);
    if (opens) fence = opens[1]!;
  }
  cut();
  return out;
}
const closes = (line: string, fence: string) => {
  const t = line.trim();
  return t.length >= fence.length && t[0] === fence[0] && t === t[0]!.repeat(t.length);
};

export interface ReadOptions {
  /** More is coming: what is begun counts as closed, and half a sign is not shown. */
  readonly open?: boolean;
}
export const readMarkdown = (source: string, { open = false }: ReadOptions = {}): readonly Block[] => blocks(source.replace(/\r\n?/g, "\n").split("\n"), open, 0);

const cells = (line: string): string[] => {
  const out: string[] = [];
  let cell = "";
  let code = false;
  const text = line.trim().replace(/^\|/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\\" && text[i + 1] === "|") {
      cell += "|";
      i++;
    } else if (c === "|" && !code) {
      out.push(cell.trim());
      cell = "";
    } else {
      if (c === "`") code = !code && text.includes("`", i + 1);
      cell += c;
    }
  }
  if (cell.trim()) out.push(cell.trim());
  return out;
};
const alignsOf = (line: string | undefined): Align[] | null => {
  if (!line || !/^[\s|:-]+$/.test(line) || !line.includes("-")) return null;
  const parts = cells(line);
  if (!parts.length || !parts.every((p) => /^:?-+:?$/.test(p))) return null;
  return parts.map((p) => (p.endsWith(":") ? (p.startsWith(":") ? "center" : "end") : "start"));
};
const startsBlock = (line: string, next: string | undefined) =>
  FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || /^ {0,3}([-*+]|1[.)])[ \t]+\S/.test(line) || (line.includes("|") && alignsOf(next) !== null);

function blocks(lines: readonly string[], open: boolean, depth: number): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (isBlank(line)) {
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const by = indent(line);
      const body: string[] = [];
      for (i++; i < lines.length && !closes(lines[i]!, fence[1]!); i++) body.push(lines[i]!.slice(Math.min(by, indent(lines[i]!))));
      // The closing sign, as far as it has come.
      if (i >= lines.length && open && /^[ \t]*[`~]{1,2}$/.test(body.at(-1) ?? "")) body.pop();
      i++;
      out.push({ is: "code", language: /^[\w+#.-]{1,30}/.exec(fence[2]!)?.[0] ?? "", text: body.join("\n") });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const text = line.slice(heading[0].length).trim();
      const end = text.search(/#+$/);
      const last = i === lines.length - 1;
      out.push({ is: "heading", level: heading[1]!.length, has: readInline(end > 0 && /[ \t]/.test(text[end - 1]!) ? text.slice(0, end).trim() : end === 0 ? "" : text, open && last) });
      i++;
      continue;
    }
    if (RULE.test(line)) {
      out.push({ is: "rule" });
      i++;
      continue;
    }
    if (depth < DEEPEST && QUOTE.test(line)) {
      const inner: string[] = [];
      for (; i < lines.length && !isBlank(lines[i]!); i++) {
        const l = lines[i]!;
        if (QUOTE.test(l)) inner.push(l.replace(QUOTE, ""));
        else if (inner.length && !isBlank(inner.at(-1)!) && !startsBlock(l, undefined)) inner.push(l);
        else break;
      }
      out.push({ is: "quote", has: blocks(inner, open && i >= lines.length, depth + 1) });
      continue;
    }
    const marker = depth < DEEPEST ? MARKER.exec(line) : null;
    if (marker) {
      const [list, next] = readList(lines, i, marker[2]!, open, depth);
      out.push(list);
      i = next;
      continue;
    }
    const align = line.includes("|") ? alignsOf(lines[i + 1]) : null;
    // Its second line is on its way: a table already, not a line full of strokes.
    const coming = open && align === null && line.trimStart().startsWith("|") && i >= lines.length - 2 && /^[\s|:-]*$/.test(lines[i + 1] ?? "");
    if (align || coming) {
      const head = cells(line);
      const last = lines.length - 1;
      const rows: (readonly Inline[])[][] = [];
      let r = i + 2;
      for (; r < lines.length && !isBlank(lines[r]!) && !(startsBlock(lines[r]!, undefined) && !lines[r]!.includes("|")); r++) {
        const c = cells(lines[r]!);
        rows.push(head.map((_, n) => readInline(c[n] ?? "", open && r === last)));
      }
      out.push({ is: "table", align: head.map((_, n) => align?.[n] ?? "start"), head: head.map((h) => readInline(h, coming)), rows });
      i = r;
      continue;
    }
    const text = [line.trim()];
    // Two spaces at the end are a line break, so they are kept until the words are read.
    const keep = (l: string) => l.trimStart();
    text[0] = keep(line);
    for (i++; i < lines.length && !isBlank(lines[i]!) && !startsBlock(lines[i]!, lines[i + 1]); i++) text.push(keep(lines[i]!));
    out.push({ is: "text", has: readInline(text.join("\n").trimEnd(), open && i >= lines.length) });
  }
  return out;
}

function readList(lines: readonly string[], from: number, sign: string, open: boolean, depth: number): [Block, number] {
  const kind = sign.at(-1)!;
  const items: ListItem[] = [];
  let loose = false;
  let i = from;
  while (i < lines.length) {
    const marker = MARKER.exec(lines[i]!);
    if (!marker || marker[2]!.at(-1) !== kind || RULE.test(lines[i]!)) break;
    const rest = lines[i]!.slice(marker[0].length);
    const pad = isBlank(rest) || indent(rest) > 4 ? 1 : indent(rest);
    const inside = marker[0].length + pad;
    const own = [rest.slice(Math.min(pad, rest.length))];
    let gap = false;
    for (i++; i < lines.length; i++) {
      const line = lines[i]!;
      if (isBlank(line)) {
        gap = true;
        own.push("");
        continue;
      }
      const by = indent(line);
      // Many set the inner list in by two, even under "1.", where three are needed.
      if (by >= inside || (by >= 2 && MARKER.test(line.trimStart()))) {
        if (gap && by < inside + 2) loose = true;
        own.push(line.slice(Math.min(by, inside)));
      } else if (!gap && !startsBlock(line, undefined) && !MARKER.test(line)) own.push(line.trimStart());
      else break;
      gap = false;
    }
    const more = i < lines.length && gap && MARKER.exec(lines[i]!)?.[2]!.at(-1) === kind;
    if (more) loose = true;
    const task = /^\[([ xX])\](?=[ \t])/.exec(own[0]!);
    if (task) own[0] = own[0]!.slice(task[0].length).trimStart();
    items.push({ done: task ? task[1] !== " " : null, has: blocks(own, open && i >= lines.length, depth + 1) });
  }
  return [{ is: "list", start: /\d/.test(sign) ? Number.parseInt(sign, 10) : null, loose, items }, i];
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: "\u00a0" };
const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);

interface Opener {
  readonly sign: string;
  count: number;
  readonly at: number;
}
/** The words of one block. Every sign is looked at once, and what looks ahead has a limit, so no text takes long. */
export function readInline(text: string, open = false): readonly Inline[] {
  const out: Inline[] = [];
  const marks: Opener[] = [];
  const brackets: { readonly at: number; readonly image: boolean; readonly marks: number }[] = [];
  /** Lengths of back ticks that are known not to come again. */
  const never = new Set<number>();
  /** Where the next ")" is, so that a link without an end is not searched for again and again. */
  let paren = -2;
  const ends = (from: number) => {
    if (paren !== -1 && paren < from) paren = text.indexOf(")", from);
    return paren !== -1 && paren - from < LONGEST_LINK;
  };
  let words = "";
  const flush = () => {
    if (words) out.push(words);
    words = "";
  };
  const wrap = (is: "strong" | "em" | "del", at: number) => {
    const has = out.splice(at + 1).filter((x) => x !== "");
    if (has.length) out.push({ is, has });
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === "\\" && i + 1 < text.length) {
      const next = text[i + 1]!;
      if (next === "\n") {
        flush();
        out.push({ is: "break" });
      } else words += /[!-/:-@[-`{-~]/.test(next) ? next : c + next;
      i += 2;
    } else if (c === "\n") {
      const hard = / {2,}$/.test(words.slice(-3));
      words = words.trimEnd();
      if (hard) {
        flush();
        out.push({ is: "break" });
      } else words += "\n";
      i++;
    } else if (c === "`") {
      let n = 1;
      while (text[i + n] === "`") n++;
      let end = -1;
      if (!never.has(n)) {
        for (let j = text.indexOf("`", i + n); j !== -1; j = text.indexOf("`", j)) {
          let m = 1;
          while (text[j + m] === "`") m++;
          if (m === n) {
            end = j;
            break;
          }
          j += m;
        }
        if (end === -1) never.add(n);
      }
      if (end === -1 && !open) {
        words += "`".repeat(n);
        i += n;
        continue;
      }
      const code = text.slice(i + n, end === -1 ? undefined : end).replace(/\n/g, " ");
      flush();
      const bare = end === -1 ? code.replace(/`+$/, "") : /^ .*\S.* $/.test(code) ? code.slice(1, -1) : code;
      if (bare) out.push({ is: "code", text: bare });
      i = end === -1 ? text.length : end + n;
    } else if (c === "*" || c === "_" || (c === "~" && text[i + 1] === "~")) {
      let n = 1;
      while (text[i + n] === c) n++;
      const [before, after] = [text[i - 1], text[i + n]];
      i += n;
      // The last thing there is, while more is coming: nobody knows yet what it will be.
      const last = open && i >= text.length;
      const canClose = !isSpace(before) && (c !== "_" || !isWord(after));
      const canOpen = !isSpace(after) && (c !== "_" || !isWord(before));
      flush();
      while (n > 0 && canClose) {
        let m = marks.length - 1;
        while (m >= 0 && marks[m]!.sign !== c) m--;
        const from = marks[m];
        if (!from || (brackets.length > 0 && from.at < brackets.at(-1)!.at)) break;
        const use = c === "~" ? 2 : Math.min(2, n, from.count);
        // One star of the two that are still to come.
        if ((c === "~" && n < 2) || (last && n < from.count)) break;
        wrap(c === "~" ? "del" : use === 2 ? "strong" : "em", from.at);
        n -= use;
        from.count -= use;
        out[from.at] = c.repeat(Math.max(0, from.count));
        marks.length = from.count > 0 ? m + 1 : m;
      }
      if (n > 0 && !last) {
        if (canOpen && marks.length < 40) marks.push({ sign: c, count: n, at: out.length });
        out.push(c.repeat(n));
      }
    } else if (c === "[" || (c === "!" && text[i + 1] === "[")) {
      flush();
      const image = c === "!";
      brackets.push({ at: out.length, image, marks: marks.length });
      if (brackets.length > 200) brackets.shift();
      out.push(image ? "![" : "[");
      i += image ? 2 : 1;
    } else if (c === "]" && brackets.length) {
      flush();
      const from = brackets.pop()!;
      const to = text[i + 1] === "(" && ends(i + 2) ? destination(text, i + 2) : null;
      const half = to === null && open && text.length - i < LONGEST_LINK && (i + 1 >= text.length || (text[i + 1] === "(" && !/[\s)]/.test(text.slice(i + 2, i + 2 + LONGEST_LINK))));
      if (!to && !half) {
        words += "]";
        i++;
        continue;
      }
      const has = out.splice(from.at + 1).filter((x) => x !== "");
      out.pop();
      marks.length = Math.min(marks.length, from.marks);
      const href = to && safeHref(to.href);
      if (from.image) {
        if (href) out.push({ is: "image", src: href, alt: plain(has) });
        else out.push(...has);
      } else if (href) {
        // No link in a link.
        brackets.length = 0;
        out.push({ is: "link", href, has: has.length ? has : [href] });
      } else out.push(...has);
      i = to ? to.end : text.length;
    } else if (c === "<") {
      const auto = /^<((?:https?:\/\/|mailto:)[^\s<>]{1,2000})>/i.exec(text.slice(i, i + LONGEST_LINK));
      const br = /^<br\s{0,4}\/?>/i.exec(text.slice(i, i + 12));
      if (auto || br) {
        flush();
        out.push(auto ? { is: "link", href: auto[1]!, has: [auto[1]!.replace(/^mailto:/i, "")] } : { is: "break" });
        i += (auto ?? br)![0].length;
      } else {
        words += c;
        i++;
      }
    } else if (c === "&") {
      const entity = /^&([a-z]{2,5}|#39);/.exec(text.slice(i, i + 8));
      const is = entity && ENTITIES[entity[1]!];
      words += is ?? c;
      i += is ? entity[0].length : 1;
    } else if ((c === "h" || c === "H") && !isWord(text[i - 1]) && !brackets.length && /^https?:\/\/[^\s<]/i.test(text.slice(i, i + 10))) {
      let href = /^[^\s<]*/.exec(text.slice(i, i + LONGEST_LINK))![0];
      href = href.replace(/[?!.,:;*_~'"`]+$/, "");
      while (href.endsWith(")") && count(href, ")") > count(href, "(")) href = href.slice(0, -1);
      flush();
      out.push({ is: "link", href, has: [href.replace(/^https?:\/\//i, "")] });
      i += href.length;
    } else {
      // Up to the next sign at once.
      const next = /[\\\n`*_~![\]<&hH]/g;
      next.lastIndex = i + 1;
      const end = next.exec(text)?.index ?? text.length;
      words += text.slice(i, end);
      i = end;
    }
  }
  flush();
  if (open) {
    const half = brackets[0];
    if (half) out[half.at] = "";
    for (const m of [...marks].reverse()) {
      out[m.at] = "";
      wrap(m.sign === "~" ? "del" : m.count >= 2 ? "strong" : "em", m.at);
    }
  }
  return joined(out);
}
const count = (text: string, c: string) => text.split(c).length - 1;

function destination(text: string, from: number): { readonly href: string; readonly end: number } | null {
  let i = from;
  const last = Math.min(text.length, from + LONGEST_LINK);
  while (i < last && /\s/.test(text[i]!)) i++;
  let href = "";
  if (text[i] === "<") {
    for (i++; i < last && text[i] !== ">"; i++) {
      if (text[i] === "\n") return null;
      href += text[i]!;
    }
    i++;
  } else {
    let deep = 0;
    for (; i < last && !/\s/.test(text[i]!); i++) {
      if (text[i] === "\\" && /[()\\]/.test(text[i + 1] ?? "")) i++;
      else if (text[i] === "(") deep++;
      else if (text[i] === ")" && deep-- === 0) break;
      href += text[i]!;
    }
  }
  while (i < last && /\s/.test(text[i]!)) i++;
  const quote = text[i];
  if (quote === '"' || quote === "'") {
    for (i++; i < last && text[i] !== quote; i++) if (text[i] === "\\") i++;
    i++;
    while (i < last && /\s/.test(text[i]!)) i++;
  }
  return text[i] === ")" && i < last ? { href, end: i + 1 } : null;
}

/** Neighbouring words as one, without the empty places that used signs leave behind. */
function joined(parts: readonly Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const p of parts) {
    if (p === "") continue;
    const before = out.at(-1);
    if (typeof p === "string" && typeof before === "string") out[out.length - 1] = before + p;
    else out.push(typeof p === "object" && "has" in p ? { ...p, has: joined(p.has) } : p);
  }
  return out;
}
/** Only the words. */
export const plain = (parts: readonly Inline[]): string => parts.map((p) => (typeof p === "string" ? p : "has" in p ? plain(p.has) : p.is === "code" ? p.text : p.is === "image" ? p.alt : " ")).join("");
