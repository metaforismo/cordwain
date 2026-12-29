import { useState, type ComponentType } from "react";
import {
  Button, ColorField, Combobox, Dialog, DropZone, Field, Form, InputOTP, PasswordField, RadioGroup, RangeSlider, SearchField, Select, style, TagField, TextArea, TextField, ToggleGroup, useForm, type Option, type Schema,
} from "cordwain";
import { log } from "./log";

const column = style({ display: "grid", gap: 14, w: 320 });
const FRUIT: readonly Option[] = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry", "Élderberry", "Fig"].map((label) => ({ value: label.toLowerCase(), label, disabled: label === "Fig" }));

function Texts() {
  const [secret, setSecret] = useState("thread");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("one");
  return (
    <div {...column}>
      <PasswordField label="Password" value={secret} onChange={setSecret} />
      <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} maxRows={5} limit={12} />
      <TextField label="Fixed" readOnly value="CW-1" onChange={(v) => log("fixed", v)} />
      <Button onClick={() => setOpen(true)}>Open</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Find"><SearchField label="Leather" value={find} onChange={setFind} onSearch={(v) => log("search", v)} found={find.length} /></Dialog>
    </div>
  );
}

function Picks() {
  const [visit, setVisit] = useState<string | null>(null);
  const [days, setDays] = useState<readonly string[]>([]);
  const [code, setCode] = useState("");
  const [many, setMany] = useState<readonly string[]>(["apple"]);
  return (
    <div {...column}>
      <Field label="Visit" hint="One hour."><RadioGroup value={visit} onChange={(v) => { log("visit", v); setVisit(v); }} options={[{ value: "shop", label: "Shop" }, { value: "home", label: "Home", disabled: true }, { value: "post", label: "Post" }]} /></Field>
      <ToggleGroup label="Days" many options={["Mon", "Tue", "Wed"].map((d) => ({ value: d, label: d }))} value={days} onChange={(v) => { log("days", v.join("+")); setDays(v); }} />
      <InputOTP label="Code" value={code} onChange={setCode} onComplete={(v) => log("code", v)} />
      <Field label="Fruits"><Select many options={FRUIT} value={many} onChange={(v) => { log("many", v.join("+")); setMany(v); }} /></Field>
      <Button>After</Button>
    </div>
  );
}

const TOWNS: readonly Option<number>[] = Array.from({ length: 10_000 }, (_, i) => ({ value: i, label: `Town ${i}` }));
const calls: string[] = [];
/** The first answer to "a" comes after the answer to "ab". */
const load = async (query: string, signal: AbortSignal): Promise<readonly Option[]> => {
  calls.push(query);
  signal.addEventListener("abort", () => log("stopped", query));
  await new Promise((done) => setTimeout(done, query === "a" ? 400 : 60));
  if (query === "broken" && calls.filter((c) => c === "broken").length === 1) throw new Error("no line");
  return [`${query || "all"} one`, `${query || "all"} two`].map((label) => ({ value: label, label }));
};
function Combos() {
  const [fruit, setFruit] = useState<string | null>("banana");
  const [town, setTown] = useState<number | null>(5000);
  const [some, setSome] = useState<readonly string[]>([]);
  const [far, setFar] = useState<string | null>(null);
  return (
    <div {...column}>
      <Field label="Fruit" hint="Pick one."><Combobox name="fruit" options={FRUIT} value={fruit} onChange={(v) => { log("fruit", v); setFruit(v); }} /></Field>
      <Combobox label="Town" options={TOWNS} value={town} onChange={(v) => { log("town", v); setTown(v); }} />
      <Combobox label="Some" many options={FRUIT} value={some} onChange={(v) => { log("some", v.join("+")); setSome(v); }} onCreate={(t) => log("create", t)} />
      <Combobox label="Far" options={load} value={far} onChange={(v) => { log("far", v); setFar(v); }} />
      <Button>After</Button>
    </div>
  );
}

function Things() {
  const [tags, setTags] = useState<readonly string[]>(["Derby"]);
  const [price, setPrice] = useState<readonly [number, number]>([20, 60]);
  const [dye, setDye] = useState("#531C26");
  return (
    <div {...column}>
      <TagField label="Words" value={tags} onChange={(v) => { log("tags", v.join("+")); setTags(v); }} check={(t) => (t.length > 12 ? "Too long." : null)} max={5} />
      <RangeSlider label="Price" value={price} gap={10} onChange={(v) => { log("range", v.join("-")); setPrice(v); }} onCommit={(v) => log("commit", v.join("-"))} format={(v) => `€ ${v}`} />
      <ColorField label="Dye" value={dye} onChange={(v) => { log("dye", v); setDye(v); }} swatches={[{ value: "#B56A17", label: "Whisky" }]} />
      <DropZone label="Photographs" many accept="image/*,.pdf" maxSize={1000} onFiles={(f) => log("files", f.map((x) => x.name).join("+"))} />
    </div>
  );
}

type Order = { name: string; email: string; sole: string | null };
const ORDER: Schema<Order> = {
  "~standard": {
    version: 1, vendor: "test",
    validate: async (v) => {
      const order = v as Order;
      const issues = [
        ...(order.name ? [] : [{ message: "Write a name.", path: ["name"] }]), ...(/.@./.test(order.email) ? [] : [{ message: "Add the part after the @.", path: [{ key: "email" }] }]), ...(order.sole ? [] : [{ message: "Choose one.", path: ["sole"] }]),
      ];
      return issues.length ? { issues } : { value: order };
    },
  },
};
function Forms() {
  const form = useForm({
    initial: { name: "", email: "", sole: null } as Order, schema: ORDER,
    onSubmit: async (values) => {
      log("sent", values.name);
      await new Promise((done) => setTimeout(done, 80));
      if (values.name === "Taken") return { email: "Someone has this address." };
      if (values.name === "Closed") return { "": "The workshop is closed." };
      if (values.name === "Broken") throw new Error("no line");
      return undefined;
    },
  });
  const sole = form.bind("sole");
  return (
    <Form form={form} {...column}>
      <TextField label="Name" {...form.field("name")} />
      <TextField label="Email" {...form.field("email")} />
      <Field label="Sole" error={form.errors.sole}><RadioGroup {...sole} options={[{ value: "l", label: "Leather" }, { value: "r", label: "Rubber" }]} /></Field>
      <Button type="submit" busy={form.busy}>Send</Button>
      <p>{form.sent ? "It is on its way" : form.changed ? "Changed" : "As it was"}</p>
    </Form>
  );
}

export const FORMS: Readonly<Record<string, ComponentType>> = { texts: Texts, picks: Picks, combos: Combos, things: Things, forms: Forms };
