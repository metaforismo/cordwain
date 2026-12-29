/**
 * Sets the saved theme before the page is drawn, so that it never shows the wrong one first.
 * Put it in the head as an inline script. It cannot fail loudly: without storage the system decides.
 */
export function themeScript({ storageKey = "ui-theme" }: { readonly storageKey?: string } = {}): string {
  const key = JSON.stringify(storageKey).replaceAll("<", "\\u003c");
  return `try{var t=localStorage.getItem(${key});if(/^[\\w-]+$/.test(t||""))document.documentElement.dataset.theme=t}catch(e){}`;
}
