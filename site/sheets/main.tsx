import { createRoot } from "react-dom/client";
import { type ComponentType } from "react";
import { Core } from "./core";
import { Data } from "./data";
import { Dates } from "./dates";
import { Feedback } from "./feedback";
import { Rest } from "./rest";
import { Forms } from "./forms";
import { Navigation } from "./navigation";

/** Pages for looking at the kit, one group at a time: ?s=core&theme=dark. */
const SHEETS: Readonly<Record<string, ComponentType>> = { core: Core, forms: Forms, navigation: Navigation, data: Data, dates: Dates, feedback: Feedback, rest: Rest };
const query = new URLSearchParams(location.search);
document.documentElement.dataset.theme = query.get("theme") ?? "light";
if (query.has("rtl")) document.documentElement.dir = "rtl";
// The camera in test/browser/look.mjs finds things with this.
Object.assign(window, { findOne: (what: string) => document.querySelector(what.replace(/^css:/, "")) });
const Show = SHEETS[query.get("s") ?? "core"] ?? Core;
createRoot(document.getElementById("root")!).render(<Show />);
