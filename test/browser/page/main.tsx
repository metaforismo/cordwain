import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { FIXTURES } from "./fixtures";
import { nameOf } from "./names";

const query = new URLSearchParams(location.search);
if (query.has("rtl")) document.documentElement.dir = "rtl";
const Show = FIXTURES[query.get("f") ?? ""];

/** The thing with this name that can be used, or else the one that shows this text. Starts with "css:" for a selector. */
function findOne(what: string): HTMLElement | null {
  if (what.startsWith("css:")) return document.querySelector<HTMLElement>(what.slice(4));
  const seen = [...document.querySelectorAll<HTMLElement>("button,input,textarea,a,[role],[tabindex],label,p,h2,span,div")].filter((el) => el.checkVisibility({ visibilityProperty: true }) && nameOf(el) === what);
  return seen.find((el) => el.matches("button,input,textarea,a,[role],[tabindex]")) ?? seen.at(-1) ?? null;
}
Object.assign(window, { findOne, nameOf, log: [] });

if (!Show) document.body.textContent = `Fixtures: ${Object.keys(FIXTURES).join(", ")}`;
else createRoot(document.getElementById("root")!).render(<StrictMode><Show /></StrictMode>);
