import { useState } from "react";
import { Calendar, DateField, DatePicker, DateRangePicker, Field, style, TimeField, type DayRange } from "cordwain";
import { Line, Part, Sheet } from "./parts";

const wide = style({ w: 260 });
const isSunday = (day: string) => new Date(day).getUTCDay() === 0;
export function Dates() {
  const [day, setDay] = useState<string | null>("2026-12-17");
  const [range, setRange] = useState<DayRange>({ from: "2026-12-10", to: "2026-12-22" });
  const [time, setTime] = useState<string | null>("10:30");
  const [none, setNone] = useState<string | null>(null);
  return (
    <Sheet>
      <Part name="Fields">
        <Line start>
          <Field label="Fitting" hint="We are closed on Sundays." {...wide}><DatePicker value={day} onChange={setDay} isDisabled={isSunday} min="2026-12-01" /></Field>
          <Field label="At" {...style({ w: 130 })}><TimeField value={time} onChange={setTime} step={15} /></Field>
          <Field label="Collect" error="Choose a day after the fitting." {...wide}><DateField value={none} onChange={setNone} /></Field>
        </Line>
        <Line start>
          <Field label="Away" {...style({ w: 340 })}><DateRangePicker value={range} onChange={setRange} presets={[{ label: "This week", value: { from: "2026-12-28", to: "2027-01-03" } }, { label: "Next week", value: { from: "2027-01-04", to: "2027-01-10" } }, { label: "January", value: { from: "2027-01-01", to: "2027-01-31" } }]} /></Field>
          <Field label="In German" {...style({ w: 160 })}><DateField value={day} onChange={setDay} locale="de" /></Field>
          <Field label="Twice twelve" {...style({ w: 150 })}><TimeField value={time} onChange={setTime} hour12 locale="en-US" /></Field>
          <Field label="24 hours" {...style({ w: 110 })}><TimeField value={time} onChange={setTime} hour12={false} readOnly /></Field>
          <Field label="Off" {...style({ w: 160 })}><DateField value={day} onChange={setDay} disabled /></Field>
        </Line>
      </Part>
      <Part name="Calendar">
        <div {...style({ display: "flex", flexWrap: "wrap", gap: 32 })}>
          <div {...style({ p: 16, r: "lg", border: "edge line", bg: "raised" })}><Calendar label="Fitting" value={day} onChange={setDay} isDisabled={isSunday} min="2026-12-01" /></div>
          <div {...style({ p: 16, r: "lg", border: "edge line", bg: "raised" })}><Calendar label="Away" range months={2} value={range} onChange={setRange} /></div>
          <div {...style({ p: 16, r: "lg", border: "edge line", bg: "raised" })}><Calendar label="In Arabic" locale="ar-EG" value={day} onChange={setDay} /></div>
        </div>
      </Part>
    </Sheet>
  );
}
