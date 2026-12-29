import { useState, type CSSProperties, type ReactNode } from "react";
import { Avatar, Button, Segmented, Slider, style, Switch } from "cordwain";

/** Under a finger everything is larger. The kit does that by itself on a phone, and here the picture of one says it. */
const TOUCH = {
  "--ui-control-sm": "36px", "--ui-control-md": "44px", "--ui-control-lg": "50px", "--ui-control-box": "24px", "--ui-radius-sm": "9px", "--ui-radius-md": "11px",
  "--ui-text-label-size": "15px", "--ui-text-label-line": "20px", "--ui-text-body-size": "16px", "--ui-text-body-line": "22px", "--ui-text-caption-size": "13px", "--ui-text-caption-line": "18px", "--ui-text-strong-size": "16px", "--ui-text-strong-line": "22px",
} as CSSProperties;

const Group = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <section aria-label={title} {...style({ display: "grid", gap: 8 })}>
    <h3 {...style({ m: 0, px: 4, text: "caption", color: "ink-secondary" })}>{title}</h3>
    <div {...style({ display: "grid", gap: 18, p: 16, bg: "raised", border: "edge line", r: "lg" })}>{children}</div>
  </section>
);

/** The settings of the traveller's app. */
export function Phone() {
  const [wake, setWake] = useState(true);
  const [early, setEarly] = useState(30);
  const [bed, setBed] = useState("lower");
  const [late, setLate] = useState(true);
  const [border, setBorder] = useState(false);
  const [offers, setOffers] = useState(false);
  return (
    <section aria-label="Settings on a phone" style={TOUCH} {...style({ w: "100%", maxW: 384, mx: "auto", p: 9, bg: { default: "ink", dark: "line-strong" }, r: 48, shadow: "float" })}>
      <div {...style({ bg: "base", r: 40, px: 18, pt: 22, pb: 26, display: "grid", gap: 20, text: "body", overflow: "hidden" })}>
        <div {...style({ display: "flex", alignItems: "center", justifyContent: "space-between" })}>
          <h2 {...style({ m: 0, font: "display", text: "title", fontSize: 28, lineHeight: "34px" })}>Settings</h2>
          <Avatar name="Ines Moreau" size={40} />
        </div>
        <Group title="Arriving">
          <Switch checked={wake} onChange={setWake} hint="With a bell, and the light over your berth">Wake me</Switch>
          <Slider label="How early" min={10} max={60} step={5} value={early} onChange={setEarly} disabled={!wake} format={(v) => `${v} min`} />
        </Group>
        <Group title="Sleeping">
          <div {...style({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 })}>
            <span>Berth</span>
            <Segmented label="Berth" options={[{ value: "lower", label: "Lower" }, { value: "upper", label: "Upper" }]} value={bed} onChange={setBed} />
          </div>
          <Switch checked={border} onChange={setBorder} hint="Off: the conductor shows your passport">Wake me at the border</Switch>
        </Group>
        <Group title="Messages">
          <Switch checked={late} onChange={setLate}>When a train is late</Switch>
          <Switch checked={offers} onChange={setOffers}>Offers</Switch>
        </Group>
        <Button variant="quiet" {...style({ color: "danger" })}>Sign out</Button>
      </div>
    </section>
  );
}
