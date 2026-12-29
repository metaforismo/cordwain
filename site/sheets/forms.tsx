import { useState } from "react";
import {
  Button, Checkbox, ColorField, Combobox, DropZone, Field, Form, InputOTP, NumberField, PasswordField, RadioGroup, RangeSlider, SearchField, Segmented, Select, style, TagField, TextArea, TextField, Toggle, ToggleGroup, useForm,
  FolderIcon, PinIcon, SearchIcon, type Option, type Schema,
} from "cordwain";
import { Held, Line, Part, Sheet } from "./parts";

const nothing = () => undefined;
const CITIES: readonly Option[] = ["Northampton", "Vienna", "Florence", "Budapest", "Paris", "Porto", "Kraków", "Osaka"].map((label, i) => ({ value: label.toLowerCase(), label, hint: `${3 + ((i * 7) % 11)} workshops`, group: i < 7 ? "Europe" : "Asia" }));
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label) => ({ value: label, label }));
const LONG = "A name that is far too long for the place it is in, because somebody wrote a whole sentence";

const order: Schema<{ name: string; email: string }> = {
  "~standard": {
    version: 1, vendor: "sheet",
    validate: (v) => {
      const { name, email } = v as { name: string; email: string };
      const issues = [...(name ? [] : [{ message: "Write the name for the shoe.", path: ["name"] }]), ...(/.@./.test(email) ? [] : [{ message: "Add the part after the @.", path: ["email"] }])];
      return issues.length ? { issues } : { value: { name, email } };
    },
  },
};
const grid = style({ display: "grid", columns: { default: 1, md: 3 }, gap: 20, alignItems: "start" });
const two = style({ display: "grid", columns: { default: 1, md: 2 }, gap: 20, alignItems: "start" });

export function Forms() {
  const [text, setText] = useState("Ines Moreau");
  const [notes, setNotes] = useState("A little wider at the ball of the left foot. No metal shank.");
  const [secret, setSecret] = useState("wax and thread");
  const [find, setFind] = useState("cordovan");
  const [visit, setVisit] = useState("shop");
  const [code, setCode] = useState("482");
  const [days, setDays] = useState<readonly string[]>(["Tue", "Wed"]);
  const [pin, setPin] = useState(true);
  const [city, setCity] = useState<string | null>("vienna");
  const [cities, setCities] = useState<readonly string[]>(["florence", "porto"]);
  const [some, setSome] = useState<readonly string[]>(["vienna", "paris"]);
  const [tags, setTags] = useState<readonly string[]>(["Norwegian welt", "Derby", "Size 41½"]);
  const [price, setPrice] = useState<readonly [number, number]>([400, 1500]);
  const [dye, setDye] = useState("#531C26");
  const [mm, setMm] = useState<number | null>(1.6);
  const form = useForm({ initial: { name: "", email: "ines@" }, schema: order, onSubmit: () => ({ "": "The workshop is closed until Monday. Your order is kept, so send it then." }) });
  return (
    <Sheet>
      <Part name="Text">
        <div {...grid}>
          <TextField label="Name" value={text} onChange={setText} limit={40} />
          <TextField label="Address of your page" start="https://" value="moreau.example" onChange={nothing} />
          <TextField label="Weight" end="g" inputMode="decimal" value="412" onChange={nothing} error="Too heavy for a summer shoe." />
          <PasswordField label="Password" value={secret} onChange={setSecret} />
          <SearchField label="Find a leather" hideLabel={false} value={find} onChange={setFind} />
          <Field label="Thickness"><NumberField label="Thickness" value={mm} onChange={setMm} step={0.1} unit="mm" /></Field>
          <TextArea label="Notes" value={notes} onChange={setNotes} limit={50} />
          <TextField label={LONG} value={LONG} onChange={nothing} hint={LONG} optional />
          <TextField label="Disabled" start={<SearchIcon />} disabled value="Closed" onChange={nothing} />
        </div>
      </Part>
      <Part name="Choice">
        <div {...two}>
          <Field label="Where shall we measure?"><RadioGroup layout="cards" value={visit} onChange={setVisit} options={[{ value: "shop", label: "In the workshop", hint: "Forty minutes, both feet, coffee", aside: "Free" }, { value: "home", label: "At your home", hint: "Within an hour of Vienna", aside: "€ 90" }, { value: "post", label: "By post", hint: "Not for a first pair", disabled: true }]} /></Field>
          <div {...style({ display: "grid", gap: 18 })}>
            <Field label="Sole" error="Choose one."><RadioGroup value={null} onChange={nothing} options={[{ value: "l", label: "Leather" }, { value: "r", label: "Rubber" }]} /></Field>
            <Field label="Toe"><RadioGroup layout="line" value="round" onChange={nothing} options={[{ value: "round", label: "Round" }, { value: "chisel", label: "Chisel" }, { value: "plain", label: "Plain" }]} /></Field>
          </div>
        </div>
        <Line>
          <ToggleGroup label="Days" many options={DAYS} value={days} onChange={setDays} /><Toggle pressed={pin} onChange={setPin} label="Pin" icon={<PinIcon />} /><Toggle pressed={false} onChange={nothing} icon={<FolderIcon />}>Archive</Toggle>
          <Segmented label="Unit" options={[{ value: "eu", label: "EU" }, { value: "uk", label: "UK" }]} value="eu" onChange={nothing} /><Checkbox checked onChange={nothing}>Trees included</Checkbox>
        </Line>
      </Part>
      <Part name="Finding">
        <div {...grid}>
          <Field label="City"><Combobox id="city" options={CITIES} value={city} onChange={setCity} /></Field>
          <Field label="Cities"><Combobox many options={CITIES} value={cities} onChange={setCities} /></Field>
          <Field label="Several"><Select many options={CITIES} value={some} onChange={setSome} /></Field>
          <Field label="Words" hint="Enter or a comma ends one."><TagField value={tags} onChange={setTags} /></Field>
          <ColorField label="Dye" value={dye} onChange={setDye} swatches={[{ value: "#531C26", label: "Colour 8" }, { value: "#B56A17", label: "Whisky" }, { value: "#1F2A24", label: "Racing green" }, { value: "#0E0C0D", label: "Black" }]} />
          <Field label="City"><Combobox options={CITIES} value={null} onChange={nothing} disabled /></Field>
        </div>
      </Part>
      <Part name="Range">
        <div {...two}>
          <Field label="Price"><RangeSlider min={0} max={2400} step={50} value={price} onChange={setPrice} format={(v) => `€ ${v}`} /></Field>
          <Held state="focus-visible"><RangeSlider label="Disabled" value={[20, 40]} onChange={nothing} disabled /></Held>
        </div>
      </Part>
      <Part name="Code">
        <Line start><InputOTP label="Code" value={code} onChange={setCode} /><Field label="Wrong" error="That was not the code."><InputOTP value="482913" onChange={nothing} /></Field></Line>
      </Part>
      <Part name="Files">
        <div {...two}>
          <DropZone label="Photographs" many accept="image/*" hint="PNG or JPEG, 20 MB at most" onFiles={nothing} onRemove={nothing} files={[{ id: "a", name: "left-foot-from-above.jpg", size: 3_410_000 }, { id: "b", name: "right-foot.jpg", progress: 0.62 }, { id: "c", name: "scan.tiff", error: "The connection broke. Add it again." }]} />
          <DropZone label="One file" onFiles={nothing} disabled />
        </div>
      </Part>
      <Part name="Form">
        <Form form={form} {...style({ maxW: 420 })}>
          <TextField label="Name in the shoe" {...form.field("name")} />
          <TextField label="Email" type="email" {...form.field("email")} />
          <div {...style({ display: "flex", gap: 8 })}><Button type="submit" variant="primary" busy={form.busy}>Send the order</Button><Button variant="quiet" disabled={!form.changed} onClick={form.reset}>Undo changes</Button></div>
        </Form>
      </Part>
    </Sheet>
  );
}
