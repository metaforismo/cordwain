import { useSyncExternalStore, type ReactNode } from "react";
import { baseStyle } from "../style";

export { themeScript } from "../style/theme-script";

const listeners = new Set<() => void>();
let storage = "ui-theme";

const read = (): string => (typeof document === "undefined" ? "system" : (document.documentElement.dataset.theme ?? "system"));

/**
 * Changes the theme of the page and remembers it. "system" follows the device.
 * Only an attribute changes: no component renders again, apart from the ones that ask with `useTheme`.
 */
export function setTheme(name: string, { storageKey = storage }: { readonly storageKey?: string } = {}): void {
  storage = storageKey;
  const root = document.documentElement;
  // Everything changes colour at once, so nothing should fade on its own.
  const still = document.createElement("style");
  still.textContent = "*,::before,::after{transition:none!important}";
  document.head.append(still);
  if (name === "system") delete root.dataset.theme;
  else root.dataset.theme = name;
  void getComputedStyle(root).color;
  requestAnimationFrame(() => still.remove());
  try {
    if (name === "system") localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, name);
  } catch {
    // Without storage the choice lasts until the page is left.
  }
  for (const tell of listeners) tell();
}

function subscribe(tell: () => void): () => void {
  listeners.add(tell);
  // Another tab, or another script, can change it too.
  const watch = new MutationObserver(tell);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    listeners.delete(tell);
    watch.disconnect();
  };
}

/** The name that was set, "system" when none was. For a theme picker. */
export const useTheme = (): string => useSyncExternalStore(subscribe, read, () => "system");

/** Another theme for a part of the page. They nest to any depth. */
export function Theme({ name, children }: { readonly name: string; readonly children?: ReactNode }) {
  return (
    <div data-theme={name} {...baseStyle({ display: "contents", color: "ink", font: "ui" })}>
      {children}
    </div>
  );
}
