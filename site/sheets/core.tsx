import { useState } from "react";
import {
  BellIcon, Button, CalendarIcon, Card, Checkbox, Dialog, Field, IconButton, Menu, MoreIcon, PersonIcon, PlusIcon, Select, Slider, style, Switch, Tabs, type MenuItem,
} from "cordwain";
import { Held, Line, Part, Sheet } from "./parts";

const nothing = () => undefined;
const VARIANTS = ["primary", "secondary", "quiet", "danger"] as const;
const NAMES = { primary: "Reserve a fitting", secondary: "Send the pattern", quiet: "Not now", danger: "Cancel order" };
const LEATHERS = [
  { value: "calf", label: "Box calf", hint: "Black, 1.2 mm" }, { value: "cordovan", label: "Shell cordovan", hint: "Colour 8, 1.8 mm" }, { value: "suede", label: "Suede", hint: "Sold out", disabled: true }, { value: "grain", label: "Scotch grain", hint: "Walnut, 1.6 mm" },
];
const ITEMS: readonly MenuItem[] = [
  { label: "Open", shortcut: "Mod O", icon: <PersonIcon /> }, { label: "Remind me", icon: <BellIcon />, items: [{ label: "Tomorrow" }] }, { label: "Move the date", icon: <CalendarIcon />, disabled: true }, { type: "separator" }, { label: "Cancel order", danger: true, icon: <MoreIcon /> },
];

export function Core() {
  const [tab, setTab] = useState("fit");
  const [volume, setVolume] = useState(38);
  const [on, setOn] = useState(true);
  const [name, setName] = useState("Ines Moreau");
  const [leather, setLeather] = useState<string | null>("cordovan");
  const [dialog, setDialog] = useState(false);
  return (
    <Sheet>
      <Part name="Button">
        {(["rest", "hover", "active", "focus-visible"] as const).map((state) => (
          <Line key={state}>{VARIANTS.map((v) => state === "rest" ? <Button key={v} variant={v}>{NAMES[v]}</Button> : <Held key={v} state={state}><Button variant={v}>{NAMES[v]}</Button></Held>)}</Line>
        ))}
        <Line>{VARIANTS.map((v) => <Button key={v} variant={v} disabled>{NAMES[v]}</Button>)}</Line>
        <Line>
          <Button size="sm">Small</Button><Button icon={<PlusIcon />}>Add a pair</Button><Button variant="primary" size="lg">Reserve a fitting</Button><Button pressed>Stays down</Button><Button busy>Sending it</Button>
          <IconButton label="More"><MoreIcon /></IconButton><IconButton label="Add" variant="secondary"><PlusIcon /></IconButton>
        </Line>
      </Part>
      <Part name="Field">
        <div {...style({ display: "grid", columns: 3, gap: 20 })}>
          <Field label="Name" value={name} onChange={setName} hint="As it should stand in the shoe." />
          <Field label="Email" type="email" value="ines@" onChange={nothing} error="Add the part after the @." />
          <Field label="Phone" optional placeholder="06 12 34 56 78" value="" onChange={nothing} />
          <Held state="focus-visible"><Field label="Focused" value="Rue du Temple" onChange={nothing} /></Held>
          <Field label="Read only" readOnly value="CW-2291" onChange={nothing} />
          <Field label="Disabled" disabled value="Not in this shop" onChange={nothing} />
          <Field label="Notes" multiline value="A little wider at the ball of the left foot. No metal shank." onChange={nothing} aside="58 of 200" />
        </div>
      </Part>
      <Part name="Select">
        <div {...style({ display: "grid", columns: 3, gap: 20 })}>
          <Field label="Leather"><Select options={LEATHERS} value={leather} onChange={setLeather} /></Field>
          <Field label="Last" error="Choose one."><Select options={LEATHERS} value={null} onChange={nothing} /></Field>
          <Field label="Sole"><Select options={LEATHERS} value="calf" onChange={nothing} disabled /></Field>
        </div>
      </Part>
      <Part name="Checkbox">
        <Line><Checkbox checked onChange={nothing}>Half rubber sole</Checkbox><Checkbox checked={false} onChange={nothing}>Toe plates</Checkbox><Checkbox checked={false} mixed onChange={nothing}>Some extras</Checkbox><Held state="focus-visible"><Checkbox checked onChange={nothing}>Focused</Checkbox></Held><Checkbox checked disabled onChange={nothing}>Disabled</Checkbox></Line>
        <Checkbox checked={false} onChange={nothing} hint="We keep your last for ten years and write when it needs a new sole.">Keep my last</Checkbox>
      </Part>
      <Part name="Switch">
        <Line><Switch checked={on} onChange={setOn}>Reminders</Switch><Switch checked={false} onChange={nothing}>Newsletter</Switch><Held state="focus-visible"><Switch checked onChange={nothing}>Focused</Switch></Held><Switch checked disabled onChange={nothing}>Disabled</Switch></Line>
      </Part>
      <Part name="Slider">
        <div {...style({ display: "grid", columns: 2, gap: 24 })}>
          <Slider label="Volume" value={volume} onChange={setVolume} format={(v) => `${v} %`} />
          <Slider label="Width" min={0} max={8} value={5} onChange={nothing} marks={[0, 1, 2, 3, 4, 5, 6, 7, 8]} format={(v) => "ABCDEFGHI"[v]!} />
          <Held state="focus-visible"><Slider label="Focused" value={70} onChange={nothing} /></Held>
          <Slider label="Disabled" value={30} disabled onChange={nothing} />
        </div>
      </Part>
      <Part name="Tabs">
        <Tabs label="Order" value={tab} onChange={setTab} tabs={[{ value: "fit", label: "Fitting", content: <p>Two visits, four weeks apart.</p> }, { value: "leather", label: "Leather", badge: 12, content: <p>Twelve skins.</p> }, { value: "sole", label: "Sole and heel", content: <p>Oak bark.</p> }, { value: "old", label: "Archive", disabled: true }]} />
      </Part>
      <Part name="Menu">
        <Line><span id="menu"><Menu items={ITEMS} trigger={(p) => <Button {...p}>Order 2291</Button>} /></span></Line>
      </Part>
      <Part name="Dialog">
        <Line><Button id="dialog" onClick={() => setDialog(true)}>Move the fitting</Button></Line>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Move the fitting" description="Ines Moreau gets a message with the new time." footer={<><Button onClick={() => setDialog(false)}>Keep Tuesday</Button><Button variant="primary" onClick={() => setDialog(false)}>Move to Thursday</Button></>}>
          <Field label="Message" value="Would Thursday at ten suit you?" onChange={nothing} />
        </Dialog>
      </Part>
      <Part name="Card">
        <div {...style({ display: "grid", columns: 3, gap: 20, alignItems: "start" })}>
          <Card title="Shell cordovan" description="Six months in the pits, then glazed by hand." aside={<IconButton size="sm" label="More"><MoreIcon /></IconButton>} footer={<><Button size="sm" variant="primary">Use this</Button><Button size="sm" variant="quiet">Compare</Button></>}>From 1,480 €. Ready in nine weeks.</Card>
          <Card title="Chosen" selected description="A seam runs along its edge.">Box calf, black, 1.2 mm.</Card>
          <Held state="hover"><Card title="A link" href="#" description="The whole card can be pressed." /></Held>
          <Card title="Sunk" sunk description="Lies in the page, for what matters less." />
        </div>
      </Part>
    </Sheet>
  );
}
