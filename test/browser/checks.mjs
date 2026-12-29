// What is wrong with a page for someone who cannot see it, hear it or point well. The names come from the browser's own
// accessibility tree, and the contrast from the colours that are painted, so neither trusts what the source says.

const NAMED = new Set(["button", "link", "checkbox", "switch", "radio", "slider", "spinbutton", "textbox", "searchbox", "combobox", "listbox", "option", "menu", "menubar", "menuitem", "menuitemcheckbox", "menuitemradio", "tab", "tabpanel", "tree", "treeitem", "grid", "table", "dialog", "alertdialog", "progressbar", "meter", "image", "img", "radiogroup", "region", "navigation", "group", "toolbar"]);
// The browser gives these to every `nav`, `fieldset` or `details`: worth a name, but only wrong when there are several.
const MAY_BE_ALONE = new Set(["navigation", "group", "table"]);

/** Everything wrong, as sentences. `within` is a selector for the part to look at. */
export async function faults(page, within = "body") {
  const { nodes } = await page.cdp("Accessibility.getFullAXTree");
  const nameless = nodes.filter((n) => !n.ignored && NAMED.has(n.role?.value) && !MAY_BE_ALONE.has(n.role.value) && !n.name?.value?.trim() && n.backendDOMNodeId);
  const said = [];
  for (const n of nameless) {
    const { object } = await page.cdp("DOM.resolveNode", { backendNodeId: n.backendDOMNodeId }).catch(() => ({}));
    if (!object?.objectId) continue;
    const { result } = await page.cdp("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: `function (within) { return this.closest?.(within) ? this.outerHTML.replace(/ (class|style|d)="[^"]*"/g, "").slice(0, 220) : null; }`, arguments: [{ value: within }], returnByValue: true });
    if (result.value) said.push(`A ${n.role.value} has no name: ${result.value}`);
  }
  return [...said, ...(await page.run(inside, within, false))];
}
/** Only what another theme can break. */
export const contrast = (page, within = "body") => page.run(inside, within, true);

/** Runs in the page. */
function inside(within, onlyContrast) {
  const out = [];
  const root = document.querySelector(within);
  if (!root) return [`There is no ${within} on this page.`];
  const short = (e) => `<${e.tagName.toLowerCase()}${e.id ? ` id=${e.id}` : ""}${e.getAttribute("role") ? ` role=${e.getAttribute("role")}` : ""}${e.getAttribute("aria-label") ? ` "${e.getAttribute("aria-label")}"` : ""}> ${e.textContent.trim().replace(/\s+/g, " ").slice(0, 40)}`;
  const all = [...root.querySelectorAll("*")].filter((e) => !e.closest("[inert]"));
  const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0;
  const FOCUS = "a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex],[contenteditable=true]";
  const usable = all.filter((e) => e.matches(FOCUS) && !e.disabled && seen(e));

  if (!onlyContrast) structure();
  paint();
  return out;

  function structure() {
    // Names that lead somewhere.
    for (const e of all) for (const attribute of ["aria-labelledby", "aria-describedby", "aria-activedescendant", "aria-errormessage", "for"]) {
      for (const id of (e.getAttribute(attribute) ?? "").split(/\s+/).filter(Boolean)) if (!document.getElementById(id)) out.push(`${attribute} leads to nothing: ${short(e)}`);
    }
    for (const e of all) if (e.getAttribute("aria-controls") && e.getAttribute("aria-expanded") === "true" && !document.getElementById(e.getAttribute("aria-controls"))) out.push(`It is open, but what it controls is not there: ${short(e)}`);
    const ids = new Map();
    for (const e of document.querySelectorAll("[id]")) ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
    for (const [id, times] of ids) if (times > 1) out.push(`The id ${id} is there ${times} times.`);

    // Roles that need company.
    const PARENTS = { option: "[role=listbox]", tab: "[role=tablist]", menuitem: "[role=menu],[role=menubar]", menuitemcheckbox: "[role=menu],[role=menubar]", menuitemradio: "[role=menu],[role=menubar]", treeitem: "[role=tree]", radio: "[role=radiogroup]", row: "[role=table],[role=grid],[role=treegrid],table", gridcell: "[role=row],tr", columnheader: "[role=row],tr", listitem: "[role=list],ul,ol" };
    const STATES = { checkbox: "aria-checked", switch: "aria-checked", radio: "aria-checked", menuitemcheckbox: "aria-checked", menuitemradio: "aria-checked", combobox: "aria-expanded", slider: "aria-valuenow", separator: null };
    for (const e of all) {
      const role = e.getAttribute("role");
      if (!role) continue;
      if (PARENTS[role] && !e.parentElement.closest(PARENTS[role])) out.push(`A ${role} stands alone: ${short(e)}`);
      if (STATES[role] && !e.matches("input") && !e.hasAttribute(STATES[role])) out.push(`A ${role} does not say ${STATES[role]}: ${short(e)}`);
    }

    // The keyboard.
    for (const e of usable) {
      if (e.closest("[aria-hidden=true]") && e.tabIndex >= 0) out.push(`Tab stops at something hidden from screen readers: ${short(e)}`);
      if (e.tabIndex > 0) out.push(`It jumps the order of Tab: ${short(e)}`);
      const outer = e.parentElement?.closest("a[href],button,[role=button],[role=link]");
      if (outer && e.matches("a[href],button,input,select,textarea")) out.push(`One control inside another: ${short(e)}`);
    }

    // The outline.
    if (within === "body") {
      if (!document.documentElement.lang) out.push("The page does not say its language.");
      if (!document.title) out.push("The page has no title.");
      const levels = all.filter((e) => /^H[1-6]$/.test(e.tagName) && seen(e)).map((e) => [Number(e.tagName[1]), e]);
      const first = levels.filter(([n]) => n === 1).length;
      if (first !== 1) out.push(`The page has ${first} headings of the first level.`);
      if (all.filter((e) => e.matches("main,[role=main]") && seen(e)).length !== 1) out.push("The page needs one main part.");
      const main = levels.filter(([, e]) => e.closest("main"));
      main.forEach(([n, e], i) => { if (i && n > main[i - 1][0] + 1) out.push(`A heading skips a level, ${main[i - 1][0]} to ${n}: ${short(e)}`); });
      const navs = all.filter((e) => e.matches("nav,[role=navigation]") && seen(e));
      if (navs.length > 1) for (const e of navs) if (!e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby")) out.push(`One of ${navs.length} navigations has no name.`);
    }

    // Something to hit: 24 px, or as much room around it. A link in a line of text is as tall as the line.
    const boxes = usable.filter((e) => e.matches("a[href],button,input,select,textarea,summary,[role=button],[role=option],[role=tab]") && e.tabIndex >= 0).map((e) => {
      const label = e.matches("input[type=checkbox],input[type=radio]") ? e.closest("label") : null;
      const r = (label ?? e).getBoundingClientRect();
      return { e, r, x: r.x + r.width / 2, y: r.y + r.height / 2, small: r.width < 23.5 || r.height < 23.5 };
    });
    for (const a of boxes) {
      if (!a.small || (a.e.matches("a") && getComputedStyle(a.e).display === "inline")) continue;
      // A larger area made by a pseudo-element, as the kit does it.
      const larger = ["::before", "::after"].some((p) => { const s = getComputedStyle(a.e, p); return s.content !== "none" && s.position === "absolute" && parseFloat(s.width) >= 23.5 && parseFloat(s.height) >= 23.5; });
      if (larger || a.e.matches("[type=range]")) continue;
      if (boxes.some((b) => b !== a && Math.hypot(b.x - a.x, b.y - a.y) < (b.small ? 24 : 12 + Math.min(b.r.width, b.r.height) / 2))) out.push(`Too small to hit, ${Math.round(a.r.width)} by ${Math.round(a.r.height)}, with another one next to it: ${short(a.e)}`);
    }

  }

  // Contrast of the text that is painted.
  function paint() {
    const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const known = new Map();
    const read = (colour) => {
      if (!known.has(colour)) {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = colour;
        pen.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
        known.set(colour, [r, g, b, a / 255]);
      }
      return known.get(colour);
    };
    const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
    const light = ([r, g, b]) => { const f = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ground = (e) => {
      const layers = [];
      for (let at = e; at; at = at.parentElement) {
        const s = getComputedStyle(at);
        const c = read(s.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      return layers.reduceRight((under, c) => over(c, under), read(getComputedStyle(document.documentElement).backgroundColor)[3] ? read(getComputedStyle(document.documentElement).backgroundColor) : [255, 255, 255, 1]);
    };
    const said = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const e = node.parentElement;
      if (!node.data.trim() || !e || e.closest("[inert],[aria-hidden=true],svg,script,style,:disabled,[aria-disabled=true],[data-disabled]") || e.closest("label")?.querySelector(":disabled") || !seen(e)) continue;
      const box = e.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const s = getComputedStyle(e);
      let opacity = 1;
      for (let at = e; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
      const back = ground(e);
      const colour = read(s.color);
      const front = over([colour[0], colour[1], colour[2], colour[3] * opacity], back);
      const [a, b] = [light(front), light(back)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      const size = parseFloat(s.fontSize);
      const least = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
      const line = `Contrast ${ratio.toFixed(2)} where ${least} is the least: ${short(e)}`;
      if (ratio < least - 0.005 && !said.has(line)) { said.add(line); out.push(line); }
    }
  }
}
