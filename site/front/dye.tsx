import { useMemo, useState } from "react";
import { Button, ColorField, style, toast } from "cordwain";
import { defaultConfig, makeTheme, parseColor, themeCss, themes, type Oklch } from "cordwain/theme";

const VATS = [
  { name: "Cordovan", colours: ["#531C26", "#B56A17", ""] },
  { name: "Harbour", colours: ["#0B5FA5", "#E8590C", ""] },
  { name: "Pine", colours: ["#1F5B45", "#C2410C", "#F4F1E6"] },
  { name: "Signal", colours: ["#FFC400", "#D6336C", ""] },
  { name: "Heather", colours: ["#7048B6", "#0C8599", "#14111C"] },
  { name: "Lime", colours: ["#B7F000", "#3B5BDB", "#F3F4EC"] },
] as const;

function wear(css: string) {
  const sheet = document.getElementById("dye") ?? document.head.appendChild(Object.assign(document.createElement("style"), { id: "dye" }));
  // The whole page changes colour in one go, so nothing fades on its own.
  sheet.textContent = `${css}*,::before,::after{transition:none!important}`;
  requestAnimationFrame(() => requestAnimationFrame(() => { sheet.textContent = css; }));
}

/** Three vats of dye. What is put in colours the whole page, the way `cordwain theme` would. */
export function Dye() {
  const [colours, setColours] = useState<readonly string[]>(VATS[0].colours);
  const dye = (next: readonly string[]) => {
    setColours(next);
    const read = next.filter(Boolean).map(parseColor);
    if (next === VATS[0].colours) return wear("");
    if (read.every((c): c is Oklch => c !== null) && read.length) wear(themeCss({ ...defaultConfig, ...makeTheme(read), themes }));
    return undefined;
  };
  const said = useMemo(() => {
    const read = colours.filter(Boolean).map(parseColor);
    if (!read.every((c): c is Oklch => c !== null)) return "One of these is not a colour yet.";
    const { moved, notes } = makeTheme(read);
    const own = moved.filter((m) => ["accent", "thread", "base"].includes(m.token));
    if (own.length) return own.map((m) => `${m.token === "base" ? "Ground" : m.token === "accent" ? "Accent" : "Thread"} went to ${m.to} in the ${m.scheme}, ${m.why}.`).slice(0, 2).join(" ");
    return notes[0] ?? "Nothing had to move. Every text can be read on every surface, light and dark.";
  }, [colours]);
  const command = `cordwain theme ${colours.filter(Boolean).map((c) => `"${c}"`).join(" ")}`;
  const put = (at: number) => (value: string) => dye(colours.map((c, i) => (i === at ? value : c)));
  return (
    <section aria-label="Your own colours" {...style({ display: "grid", gap: 16, minW: 0 })}>
      <div role="group" aria-label="Colours to try" {...style({ display: "flex", flexWrap: "wrap", gap: 8 })}>
        {VATS.map(({ name, colours: vat }) => (
          <Button key={name} size="sm" pressed={vat.every((c, i) => c === colours[i])} onClick={() => dye(vat)} icon={<span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 9, background: vat[0], boxShadow: `0 0 0 2px ${vat[1]}` }} />}>{name}</Button>
        ))}
      </div>
      <div {...style({ display: "grid", columns: { default: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))" }, gap: 12 })}>
        <ColorField label="Accent" value={colours[0]!} onChange={put(0)} />
        <ColorField label="Thread" value={colours[1]!} onChange={put(1)} />
        <ColorField label="Ground" optional value={colours[2]!} onChange={put(2)} />
      </div>
      <p aria-live="polite" {...style({ m: 0, minH: 40, color: "ink-secondary", textWrap: "pretty" })}>{said}</p>
      <div><Button size="sm" variant="quiet" onClick={() => { void navigator.clipboard.writeText(command).then(() => toast("Command copied", { id: "copy", detail: command }), () => toast("The browser did not allow copying", { id: "copy", kind: "error", detail: command })); }} {...style({ ms: -10 })}>Copy the command for this theme</Button></div>
    </section>
  );
}
