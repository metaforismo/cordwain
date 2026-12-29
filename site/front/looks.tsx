import { useState } from "react";
import { Badge, Button, Segmented, setTheme, Slider, style, Switch, Theme, useTheme } from "cordwain";
import { Dye } from "./dye";

const LOOKS = [
  { name: "light", title: "Light", say: "Shell cordovan on cool paper." },
  { name: "dark", title: "Dark", say: "The same workshop with one lamp on." },
  { name: "fair", title: "Fair", say: "Loud, round and thick, for a stall that wants to be seen." },
  { name: "ledger", title: "Ledger", say: "Square and flat, for figures and long days." },
] as const;

/** The same small screen, so that only the theme is different. */
function Scene({ name }: { readonly name: string }) {
  const [berth, setBerth] = useState("lower");
  const [minutes, setMinutes] = useState(30);
  const [bell, setBell] = useState(true);
  return (
    <div {...style({ display: "grid", gap: 18, p: 20, bg: "raised", border: "edge line", r: "lg" })}>
      <div {...style({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 })}>
        <strong {...style({ font: "display", text: "title" })}>Sleeper, NJ 40</strong>
        <Badge tone="warning">3 left</Badge>
      </div>
      <Segmented label={`Berth, ${name}`} options={[{ value: "lower", label: "Lower" }, { value: "upper", label: "Upper" }]} value={berth} onChange={setBerth} />
      <Slider label={`Wake me before arriving, ${name}`} value={minutes} onChange={setMinutes} min={5} max={60} step={5} format={(v) => `${v} min`} />
      <Switch checked={bell} onChange={setBell}>With a bell</Switch>
      <div {...style({ display: "flex", gap: 10 })}><Button variant="primary">Book it</Button><Button>Keep looking</Button></div>
    </div>
  );
}

/** All four themes at the same time, and the vats for a fifth. */
export function Looks() {
  const now = useTheme();
  return (
    <div {...style({ display: "grid", gap: 44 })}>
      <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 16 })}>
        {LOOKS.map(({ name, title, say }) => (
          <Theme key={name} name={name}>
            <section aria-label={title} {...style({ display: "grid", rows: "auto minmax(0, 1fr)", gap: 20, h: "100%", p: { default: 16, md: 24 }, bg: "base", color: "ink", font: "ui", text: "body", border: "edge line", r: "xl" })}>
              <div {...style({ display: "flex", alignItems: "start", justifyContent: "space-between", gap: 12 })}>
                <div {...style({ minW: 0 })}><h2 {...style({ m: 0, font: "display", text: "title" })}>{title}</h2><p {...style({ mt: 2, mb: 0, color: "ink-secondary", textWrap: "pretty" })}>{say}</p></div>
                <Button size="sm" pressed={now === name} onClick={() => setTheme(name)} aria-label={`Use ${title} on this page`}>Use</Button>
              </div>
              <Scene name={title} />
            </section>
          </Theme>
        ))}
      </div>
      <section {...style({ display: "grid", gap: 16 })}>
        <h2 {...style({ m: 0, font: "display", text: "title" })}>Try your own colours</h2>
        <Dye />
      </section>
    </div>
  );
}
