import { useState } from "react";
import { Calendar, DateField, DatePicker, DateRangePicker, Field, TimeField, type DayRange } from "cordwain";
import type { Pages } from "./type";

const still = () => undefined;

export const pages: Pages = {
  Calendar: {
    when: "When the days themselves matter: which are free, which is a Friday. For a date that people know by heart, such as a birthday, use a `DateField`.",
    Show() {
      const [night, setNight] = useState<string | null>("2027-01-15");
      return <Calendar label="Night of travel" value={night} onChange={setNight} min="2027-01-04" isDisabled={(day) => new Date(day).getUTCDay() === 2} />;
    },
    keys: [["ArrowRight", "The next day"], ["ArrowDown", "The same day a week later"], ["Home", "The first day of the week"], ["PageDown", "The next month"], ["Shift PageDown", "The next year"], ["Enter", "Chooses the day"]],
    reads: "The whole date with its weekday, and whether it is chosen or cannot be. A new month is said when it comes.",
    yes: { say: "Shut the days that cannot be, so nobody has to try.", Show() { return <Calendar label="Night" value="2027-01-15" onChange={still} isDisabled={(d) => d < "2027-01-10"} />; } },
    no: { say: "Send people through forty years of months for a birthday.", Show() { return <Calendar label="Birthday" value="1987-03-02" onChange={still} />; } },
  },
  DateField: {
    when: "For a date that people know. Its parts stand in the order of the language, and there is no wrong way to type it.",
    Show() {
      const [born, setBorn] = useState<string | null>("1987-03-02");
      return <Field label="Born on" style={{ width: 180 }}><DateField value={born} onChange={setBorn} max="2026-12-31" /></Field>;
    },
    keys: [["0 to 9", "Writes the part, and goes on when it is full"], ["ArrowUp", "One more"], ["ArrowDown", "One less"], ["ArrowRight", "To the next part"], ["Backspace", "Empties the part"]],
    reads: "Each part as a number with its name: day, month, year. The label is said with the first.",
    yes: { say: "Let the language decide the order.", Show() { return <Field label="Born on"><DateField locale="de" value="1987-03-02" onChange={still} /></Field>; } },
    no: { say: "Ask for one order in a text field.", Show() { return <Field label="Born on (YYYY/MM/DD)" value="2.3.87" onChange={still} error="Wrong format." />; } },
  },
  TimeField: {
    when: "For a time of day. With `step` the arrow keys go in quarters of an hour, or what you say.",
    Show() {
      const [at, setAt] = useState<string | null>("19:23");
      return <Field label="Leaving after" style={{ width: 140 }}><TimeField value={at} onChange={setAt} step={15} /></Field>;
    },
    keys: [["0 to 9", "Writes the part"], ["ArrowUp", "One step later"], ["ArrowDown", "One step earlier"], ["A", "Before noon, where the language counts to twelve"]],
    reads: "Hours, minutes, and before or after noon where the language has it, each with its name.",
    yes: { say: "Take steps that make sense for the thing.", Show() { return <Field label="Breakfast at"><TimeField value="07:15" step={15} onChange={still} /></Field>; } },
    no: { say: "Use it for how long something takes.", Show() { return <Field label="Length of the journey"><TimeField value="11:40" onChange={still} /></Field>; } },
  },
  DatePicker: {
    when: "For a date that some type and others look for. It is a `DateField` with a `Calendar` behind a button.",
    Show() {
      const [night, setNight] = useState<string | null>("2027-01-15");
      return <Field label="Night of travel" hint="No train on Tuesdays." style={{ width: 220 }}><DatePicker value={night} onChange={setNight} min="2027-01-04" isDisabled={(day) => new Date(day).getUTCDay() === 2} /></Field>;
    },
    keys: [["Alt ArrowDown", "Opens the calendar on the chosen day"], ["Escape", "Closes it"], ["0 to 9", "Writes the part"]],
    reads: "The parts of the date, then the button that opens the calendar, with the date that is chosen.",
    yes: { say: "Say which days cannot be, next to the field.", Show() { return <Field label="Night" hint="No train on Tuesdays."><DatePicker value="2027-01-15" onChange={still} /></Field>; } },
    no: { say: "Take the typing away and leave only the calendar.", Show() { return <Field label="Night"><DatePicker value="2027-01-15" onChange={still} readOnly /></Field>; } },
  },
  DateRangePicker: {
    when: "For the first and the last day of something. `presets` are for what is asked for most.",
    Show() {
      const [away, setAway] = useState<DayRange>({ from: "2027-01-15", to: "2027-01-24" });
      return (
        <Field label="Away" style={{ width: 330 }}>
          <DateRangePicker value={away} onChange={setAway} presets={[{ label: "One weekend", value: { from: "2027-01-15", to: "2027-01-17" } }, { label: "Ten days", value: { from: "2027-01-15", to: "2027-01-24" } }]} />
        </Field>
      );
    },
    keys: [["Alt ArrowDown", "Opens the calendar"], ["Enter", "Chooses the first day, then the last"], ["Escape", "Takes the first day back, then closes"]],
    reads: "Two dates by the names in `ends`. In the calendar, whether a day is the first, the last, or between.",
    yes: { say: "Offer the usual lengths.", Show() { return <Field label="Away"><DateRangePicker value={{ from: "2027-01-15", to: "2027-01-17" }} onChange={still} presets={[{ label: "One weekend", value: { from: "2027-01-15", to: "2027-01-17" } }]} /></Field>; } },
    no: { say: "Use two single pickers that know nothing of each other.", Show() { return <Field label="To" error="Before the first day."><DatePicker value="2027-01-02" onChange={still} /></Field>; } },
  },
};
