import { useState, type ComponentType } from "react";
import { Button, Calendar, DateField, DatePicker, DateRangePicker, Dialog, Field, style, TimeField, type DayRange } from "cordwain";
import { log } from "./log";

const column = style({ display: "grid", justifyItems: "start", gap: 12, w: 360 });
const isSunday = (day: string) => new Date(day).getUTCDay() === 0;

function One() {
  const [day, setDay] = useState<string | null>("2026-06-17");
  return <div {...column}><Button>Before</Button><Calendar label="Fitting" value={day} onChange={(d) => { log("day", d); setDay(d); }} isDisabled={isSunday} min="2026-05-10" max="2027-08-20" /><Button>After</Button></div>;
}
function Two() {
  const [range, setRange] = useState<DayRange>({ from: null, to: null });
  return <Calendar label="Away" range value={range} min="2026-06-01" max="2026-07-31" onChange={(r) => { log("range", r.from, r.to); setRange(r); }} />;
}
function Typed() {
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>("14:30");
  const [half, setHalf] = useState<string | null>("00:15");
  return (
    <form {...column} onSubmit={(e) => { e.preventDefault(); log("sent", new FormData(e.currentTarget).get("born")); }}>
      <Field label="Born" hint="As on the passport."><DateField name="born" value={day} max="2026-12-31" onChange={(d) => { log("born", d); setDay(d); }} locale="en-GB" /></Field>
      <Field label="At"><TimeField value={time} step={15} hour12={false} onChange={(t) => { log("at", t); setTime(t); }} /></Field>
      <TimeField label="Alarm" value={half} hour12 locale="en-US" onChange={(t) => { log("alarm", t); setHalf(t); }} />
      <DateField label="Fixed" value="2026-06-03" readOnly onChange={(d) => log("fixed", d)} locale="en-GB" />
      <Button type="submit">Send</Button>
    </form>
  );
}
function Picked() {
  const [day, setDay] = useState<string | null>("2026-06-17");
  const [range, setRange] = useState<DayRange>({ from: "2026-06-10", to: "2026-06-12" });
  const [open, setOpen] = useState(false);
  return (
    <>
    <Button onClick={() => setOpen(true)}>Order</Button>
    <Dialog title="Order" open={open} onClose={() => setOpen(false)}>
      <Field label="Collect"><DatePicker value={day} onChange={(d) => { log("collect", d); setDay(d); }} isDisabled={isSunday} locale="en-GB" /></Field>
      <Field label="Away"><DateRangePicker value={range} onChange={(r) => { log("away", r.from, r.to); setRange(r); }} locale="en-GB" presets={[{ label: "All June", value: { from: "2026-06-01", to: "2026-06-30" } }]} /></Field>
    </Dialog>
    </>
  );
}
export const DATES: Readonly<Record<string, ComponentType>> = { calendar: One, range: Two, dates: Typed, datepickers: Picked };
