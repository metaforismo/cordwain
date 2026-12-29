import { StrictMode, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

export const LABELS = Array.from({ length: 1000 }, (_, i) => `Button ${i}`);
let renders = 0;
export const counted = () => { renders++; };

/** The page the measurements talk to: `show("buttons")`, `clear()`. */
export function run(views: Readonly<Record<string, () => ReactNode>>): void {
  let set: (name: string) => void = () => undefined;
  function App() {
    const [name, setName] = useState("");
    set = setName;
    return views[name]?.() ?? null;
  }
  createRoot(document.getElementById("root")!).render(<App />);
  Object.assign(window, { show: (name: string) => flushSync(() => set(name)), renders: () => renders });
}
export { StrictMode };
