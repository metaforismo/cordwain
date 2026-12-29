/** Close to what a screen reader says, for finding things in tests. */
export function nameOf(el: Element | null): string {
  if (!el) return "";
  if (el === document.body) return "body";
  const own = el.getAttribute("aria-label");
  if (own) return own;
  const by = el.getAttribute("aria-labelledby");
  const label = by ? document.getElementById(by.split(" ")[0]!)?.textContent : (el as HTMLInputElement).labels?.[0]?.textContent;
  return (label ?? el.textContent ?? "").trim();
}
