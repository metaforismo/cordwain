import { baseStyle } from "../style";

/** A text with the letters marked that were typed to find it. */
export function Marked({ text, at }: { readonly text: string; readonly at: readonly number[] }) {
  if (!at.length) return text;
  const marked = new Set(at);
  const parts: { text: string; on: boolean }[] = [];
  [...text].forEach((c, i) => {
    const on = marked.has(i);
    const last = parts.at(-1);
    if (last?.on === on) last.text += c;
    else parts.push({ text: c, on });
  });
  return parts.map((p, i) => (p.on ? <b key={i} {...baseStyle({ color: "accent-ink", fontWeight: 650 })}>{p.text}</b> : <span key={i}>{p.text}</span>));
}
