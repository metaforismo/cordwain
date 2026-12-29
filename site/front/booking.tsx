import { useState } from "react";
import { Button, Calendar, Checkbox, Field, NumberField, RadioGroup, Stepper, style, TextField, toast } from "cordwain";

const BERTHS = [
  { value: "couchette", label: "Couchette", hint: "Four in a cabin, sheets and a pillow", price: 59 },
  { value: "sleeper", label: "Sleeper", hint: "Two in a cabin, with a basin", price: 129 },
  { value: "single", label: "Alone", hint: "A door that locks, and a shower", price: 219 },
];
const FULL = ["2027-01-13", "2027-01-16", "2027-01-23"];
const long = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const money = (n: number) => `\u2066€ ${n}\u2069`;

/** A berth for a night: the day, the bed, who sleeps in it, and what it costs. */
export function Booking() {
  const [night, setNight] = useState<string | null>("2027-01-15");
  const [berth, setBerth] = useState("sleeper");
  const [people, setPeople] = useState<number | null>(2);
  const [breakfast, setBreakfast] = useState(true);
  const [name, setName] = useState("Ines Moreau");
  const [sending, setSending] = useState(false);
  const bed = BERTHS.find((b) => b.value === berth)!;
  const count = people ?? 1;
  const total = bed.price * count + (breakfast ? 12 * count : 0);
  return (
    <section aria-label="A booking" {...style({ container: true, bg: "raised", border: "edge line", r: "xl", overflow: "hidden", minW: 0 })}>
      <div {...style({ display: "grid", gap: 18, px: { default: 20, "@>=640": 32 }, pt: 28, pb: 22 })}>
        <div {...style({ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 })}>
          <h2 {...style({ m: 0, font: "display", text: "title", fontSize: 26, lineHeight: "32px" })}>Vienna to Florence, asleep</h2>
          <span {...style({ color: "ink-secondary" })}>Leaves 19:23, arrives 6:18</span>
        </div>
        <Stepper label="Your booking" current={1} steps={[{ label: "Journey" }, { label: "Night and berth" }, { label: "Pay" }]} />
      </div>
      <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", "@>=640": "auto minmax(0, 1fr)" }, gap: { default: 24, "@>=640": 36 }, px: { default: 20, "@>=640": 32 }, py: 24, borderT: "line" })}>
        <Calendar label="Night of travel" value={night} onChange={setNight} min="2027-01-04" isDisabled={(d) => FULL.includes(d) || new Date(d).getUTCDay() === 2} />
        <div {...style({ display: "grid", gap: 20, alignContent: "start", minW: 0 })}>
          <Field label="Where you sleep"><RadioGroup layout="cards" value={berth} onChange={setBerth} options={BERTHS.map(({ price, ...b }) => ({ ...b, aside: money(price) }))} /></Field>
          <div {...style({ display: "grid", columns: "120px minmax(0, 1fr)", gap: 16 })}>
            <Field label="Travellers"><NumberField value={people} onChange={setPeople} min={1} max={4} /></Field>
            <TextField label="Name on the door" value={name} onChange={setName} />
          </div>
          <Checkbox checked={breakfast} onChange={setBreakfast}>Breakfast in the berth, € 12 each</Checkbox>
        </div>
      </div>
      <div {...style({ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16, px: { default: 20, "@>=640": 32 }, py: 20, borderT: "line", bg: "base" })}>
        <p aria-live="polite" {...style({ m: 0, color: "ink-secondary" })}>
          <strong {...style({ color: "ink", text: "title", font: "display", fontVariantNumeric: "tabular-nums" })}>{money(total)}</strong>
          <span {...style({ ms: 12 })}>{bed.label}, {count === 1 ? "one person" : `${count} people`}{night && `, ${long.format(new Date(night))}`}</span>
        </p>
        <Button variant="primary" size="lg" busy={sending} disabled={!night} onClick={() => {
          setSending(true);
          setTimeout(() => {
            setSending(false);
            toast("Berth 42 is yours", { id: "booked", kind: "success", detail: "The ticket is on its way to your mail." });
          }, 1100);
        }}>Go on to pay</Button>
      </div>
    </section>
  );
}
