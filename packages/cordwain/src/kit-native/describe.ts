/** React Native has no `aria-describedby`. What a named text says is kept here, so a control can read it out as its hint. */
const texts = new Map<string, string>();

export function describe(id: string | undefined, words: string | undefined): (() => void) | undefined {
  if (!id || !words) return undefined;
  texts.set(id, words);
  return () => {
    if (texts.get(id) === words) texts.delete(id);
  };
}

/** The words behind the names in `aria-describedby`, or nothing. */
export function described(ids: string | undefined): string | undefined {
  const words = ids?.split(/\s+/).map((id) => texts.get(id)).filter(Boolean).join(" ");
  return words || undefined;
}
