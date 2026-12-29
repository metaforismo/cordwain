import { useState } from "react";
import { Checkbox, ColorField, Combobox, Field, RadioGroup, RangeSlider, Segmented, Select, Slider, Stack, Switch } from "cordwain";
import type { Pages } from "./type";

const CITIES = ["Vienna", "Florence", "Budapest", "Kraków", "Hamburg", "Zürich", "Zagreb", "Venice"].map((city) => ({ value: city, label: city }));
const still = () => undefined;

export const pages: Pages = {
  Checkbox: {
    when: "For yes or no in a form that is sent later, and for any number of a list. What takes effect at once is a `Switch`.",
    Show() {
      const [breakfast, setBreakfast] = useState(true);
      const [bicycle, setBicycle] = useState(false);
      return (
        <Stack>
          <Checkbox checked={breakfast} onChange={setBreakfast} hint="Coffee, two rolls, and the papers of the city you wake up in.">Breakfast in the berth</Checkbox>
          <Checkbox checked={bicycle} onChange={setBicycle}>Room for a bicycle</Checkbox>
        </Stack>
      );
    },
    keys: [["Space", "Puts the tick or takes it away"]],
    reads: "The text, checked, not checked or partly checked, and the hint.",
    yes: { say: "Write it so that the tick means yes.", Show() { return <Checkbox checked onChange={still}>Send me the receipt</Checkbox>; } },
    no: { say: "Make people tick something to say no.", Show() { return <Checkbox checked={false} onChange={still}>Do not send me no receipt</Checkbox>; } },
  },
  Switch: {
    when: "For a setting that takes effect at once. When a button has to be pressed afterwards, use a `Checkbox`.",
    Show() {
      const [wake, setWake] = useState(true);
      const [quiet, setQuiet] = useState(false);
      return (
        <Stack gap={14} style={{ width: 320 }}>
          <Switch checked={wake} onChange={setWake} hint="Thirty minutes before your station.">Wake me</Switch>
          <Switch checked={quiet} onChange={setQuiet}>Quiet carriage</Switch>
        </Stack>
      );
    },
    keys: [["Space", "Turns it on or off"], ["Enter", "Turns it on or off"]],
    reads: "The text, that it is a switch, and on or off. A finger can also pull the knob.",
    yes: { say: "Name the thing, and let the switch say on or off.", Show() { return <Switch checked onChange={still}>Wake me</Switch>; } },
    no: { say: "Put it beside a save button. Then it is not clear when it counts.", Show() { return <Switch checked onChange={still}>Wake me (press save to apply)</Switch>; } },
  },
  RadioGroup: {
    when: "For one of two to about six, when people should see them all and compare. For more use a `Select`.",
    Show() {
      const [berth, setBerth] = useState("sleeper");
      return (
        <Field label="Where you sleep" style={{ width: 360 }}>
          <RadioGroup layout="cards" value={berth} onChange={setBerth} options={[
            { value: "couchette", label: "Couchette", hint: "Four in a cabin, sheets and a pillow", aside: "€ 59" },
            { value: "sleeper", label: "Sleeper", hint: "Two in a cabin, with a basin", aside: "€ 129" },
            { value: "single", label: "Alone", hint: "A door that locks", aside: "€ 219", disabled: true },
          ]} />
        </Field>
      );
    },
    keys: [["Tab", "To the one that is chosen"], ["ArrowDown", "Chooses the next one"], ["ArrowUp", "Chooses the one before"]],
    reads: "The group with its label, then the text, whether it is chosen, and which of how many it is.",
    yes: { say: "Choose the usual one beforehand when there is one.", Show() { return <RadioGroup label="Seat" value="w" onChange={still} options={[{ value: "w", label: "Window" }, { value: "a", label: "Aisle" }]} />; } },
    no: { say: "Use it for a single yes or no.", Show() { return <RadioGroup label="Breakfast" value="n" onChange={still} options={[{ value: "y", label: "Yes" }, { value: "n", label: "No" }]} />; } },
  },
  Segmented: {
    when: "For two to five short choices that change what is shown at once: a unit, a view, a period. One is always on.",
    Show() {
      const [span, setSpan] = useState("night");
      return <Segmented label="Period" value={span} onChange={setSpan} options={[{ value: "night", label: "Tonight" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />;
    },
    keys: [["Tab", "To the one that is on"], ["ArrowRight", "Turns on the next one"], ["Home", "The first"], ["End", "The last"]],
    reads: "A group of radio buttons with its label. Under a finger, press and slide to another one before letting go.",
    yes: { say: "Keep the words about equally long.", Show() { return <Segmented label="Berth" value="low" onChange={still} options={[{ value: "low", label: "Lower" }, { value: "up", label: "Upper" }]} />; } },
    no: { say: "Use it for pages with different content. Those are `Tabs`.", Show() { return <Segmented label="Pages" value="a" onChange={still} options={[{ value: "a", label: "Your tickets" }, { value: "b", label: "Help and contact" }]} />; } },
  },
  Select: {
    when: "For one, or with `many` several, of up to about thirty that people know. When they have to search, use a `Combobox`.",
    Show() {
      const [from, setFrom] = useState<string | null>("Vienna");
      const [via, setVia] = useState<readonly string[]>(["Venice", "Zagreb"]);
      return (
        <Stack gap={18} style={{ width: 260 }}>
          <Field label="From"><Select options={CITIES} value={from} onChange={setFrom} /></Field>
          <Field label="Stop in"><Select many options={CITIES} value={via} onChange={setVia} /></Field>
        </Stack>
      );
    },
    keys: [["Enter", "Opens it, and chooses"], ["ArrowDown", "Opens it, and goes to the next one"], ["Home", "The first"], ["End", "The last"], ["Escape", "Closes it without a change"], ["A to Z", "Goes to what begins with these letters, also while it is closed"]],
    reads: "The label, the value, and whether it is open. In the list, each one with its place and whether it is chosen.",
    yes: { say: "Put them in an order that people know.", Show() { return <Field label="Class"><Select options={[{ value: "2", label: "Second" }]} value="2" onChange={still} /></Field>; } },
    no: { say: "Hide two choices behind a press. Show them with a `RadioGroup`.", Show() { return <Field label="Return ticket"><Select options={[{ value: "y", label: "Yes" }]} value="y" onChange={still} /></Field>; } },
  },
  Combobox: {
    when: "For one or several out of very many. The list can be a function that asks a server, and `onCreate` lets people add what is missing.",
    Show() {
      const [to, setTo] = useState<string | null>("Florence");
      return <Field label="To" style={{ width: 260 }}><Combobox options={CITIES} value={to} onChange={setTo} placeholder="City" /></Field>;
    },
    keys: [["ArrowDown", "Opens the list, and goes to the next one"], ["Enter", "Chooses"], ["Escape", "Closes the list, then empties the field"], ["Backspace", "With `many`, in an empty field, takes the last one away"]],
    reads: "The label and that a list belongs to it. The one the arrow keys are on is read, and how many were found.",
    yes: { say: "Say what to type when nothing is found.", Show() { return <Field label="To" hint="Zurich also finds Zürich."><Combobox options={CITIES} value={null} onChange={still} /></Field>; } },
    no: { say: "Use it for five things. A `Select` shows them without typing.", Show() { return <Field label="Class"><Combobox options={[{ value: "1", label: "First" }]} value="1" onChange={still} /></Field>; } },
  },
  Slider: {
    when: "For a value where the feeling matters more than the number: loudness, warmth, how early. For an exact number add a `NumberField`.",
    Show() {
      const [early, setEarly] = useState(30);
      return <Slider label="Wake me before" value={early} onChange={setEarly} min={5} max={60} step={5} format={(v) => `${v} min`} style={{ width: 300 }} />;
    },
    keys: [["ArrowRight", "One step more"], ["ArrowLeft", "One step less"], ["PageUp", "A tenth more"], ["PageDown", "A tenth less"], ["Home", "The smallest"], ["End", "The largest"]],
    reads: "The label and the value as `format` writes it.",
    yes: { say: "Show the value in words that mean something.", Show() { return <Slider label="Wake me before" value={30} max={60} onChange={still} format={(v) => `${v} min`} />; } },
    no: { say: "Ask for an exact number with it.", Show() { return <Slider label="Year of birth" value={1987} min={1900} max={2026} onChange={still} />; } },
  },
  RangeSlider: {
    when: "For two ends of one thing, such as a price from and to. The part between can be taken and moved as one.",
    Show() {
      const [price, setPrice] = useState<readonly [number, number]>([60, 180]);
      return <RangeSlider label="Price" value={price} onChange={setPrice} min={0} max={300} step={10} format={(v) => `€ ${v}`} style={{ width: 300 }} />;
    },
    keys: [["Tab", "From one end to the other"], ["ArrowRight", "One step more"], ["ArrowLeft", "One step less"]],
    reads: "Two sliders, called by the names in `ends`, each with its value and how far it can go.",
    yes: { say: "Tell how much is left in the range.", Show() { return <RangeSlider label="Price, 14 berths" value={[60, 180]} max={300} onChange={still} format={(v) => `€ ${v}`} />; } },
    no: { say: "Use it for days. A `DateRangePicker` knows weekends and months.", Show() { return <RangeSlider label="Day of the year" value={[12, 19]} max={365} onChange={still} />; } },
  },
  ColorField: {
    when: "For a colour of people's own. For a few that are given, `RadioGroup` or `swatches` alone will do.",
    Show() {
      const [colour, setColour] = useState("#0B5FA5");
      return <ColorField label="Colour of the line" value={colour} onChange={setColour} swatches={[{ value: "#0B5FA5", label: "Harbour" }, { value: "#A63A2B", label: "Brick" }, { value: "#2F6B4F", label: "Pine" }]} style={{ width: 240 }} />;
    },
    keys: [["Enter", "On the swatch, opens the field of colours"], ["ArrowRight", "In it, stronger"], ["ArrowUp", "In it, lighter"], ["Escape", "Closes it"]],
    reads: "The text field with the colour as it is written. In the field of colours, how strong and how light it is.",
    yes: { say: "Give the colours that people usually want.", Show() { return <ColorField label="Line" value="#0B5FA5" onChange={still} swatches={[{ value: "#0B5FA5", label: "Harbour" }]} />; } },
    no: { say: "Let a colour alone carry a meaning.", Show() { return <ColorField label="Red for late, green for on time" value="#C4002B" onChange={still} />; } },
  },
};
