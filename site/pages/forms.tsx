import { useState } from "react";
import { Area, Button, DropZone, Field, Form, Input, InputGroup, InputOTP, Label, NumberField, PasswordField, SearchField, SearchIcon, Stack, TagField, TextArea, TextField, useForm, type DropFile, type Schema } from "cordwain";
import type { Pages } from "./type";

const traveller: Schema<{ name: string; email: string }> = {
  "~standard": {
    version: 1,
    vendor: "example",
    validate(value) {
      const { name, email } = value as { name: string; email: string };
      const issues = [];
      if (!name) issues.push({ message: "Write the name as in the passport.", path: ["name"] });
      if (!/.@./.test(email)) issues.push({ message: "Add the part after the @.", path: ["email"] });
      return issues.length ? { issues } : { value: { name, email } };
    },
  },
};
const still = () => undefined;

export const pages: Pages = {
  Form: {
    when: "Around fields that are sent together. It takes any Standard Schema, such as one from Zod or Valibot, and what the server answers.",
    Show() {
      const form = useForm({
        initial: { name: "", email: "ines@" },
        schema: traveller,
        onSubmit: () => ({ email: "This address has a ticket for that night already." }),
      });
      return (
        <Form form={form} style={{ width: 340 }}>
          <TextField label="Name" {...form.field("name")} />
          <TextField label="Email" type="email" {...form.field("email")} />
          <Button type="submit" variant="primary" busy={form.busy}>Book the berth</Button>
        </Form>
      );
    },
    keys: [["Enter", "Sends it from any one-line field"]],
    reads: "What is wrong with the whole form, as soon as it is known. The focus goes to the first field that is wrong, and its error is read with it.",
    yes: { say: "Check when it is sent, and say how to put it right.", Show() { return <TextField label="Email" value="ines@" onChange={still} error="Add the part after the @." />; } },
    no: { say: "Lock the button and leave people guessing.", Show() { return <Stack><TextField label="Email" value="ines@" onChange={still} /><Button variant="primary" disabled>Book the berth</Button></Stack>; } },
  },
  Field: {
    when: "Around any control of the kit. It gives the control its name, its help and its error, so none of them can be forgotten.",
    Show() {
      const [seats, setSeats] = useState<number | null>(2);
      return (
        <Field label="Travellers" hint="Children under six go free." style={{ width: 220 }}>
          <NumberField value={seats} onChange={setSeats} min={1} max={6} />
        </Field>
      );
    },
    reads: "The control with the label as its name, then the help and the error as its description.",
    yes: { say: "Keep the label above, also when the field is filled.", Show() { return <Field label="Name" value="Ines Moreau" onChange={still} />; } },
    no: { say: "Use the placeholder as the label. It is gone with the first letter.", Show() { return <Field label="Name" hideLabel placeholder="Name" value="" onChange={still} />; } },
  },
  TextField: {
    when: "For one line of text. What belongs to the value but is not typed goes into `start` and `end`.",
    Show() {
      const [name, setName] = useState("Ines Moreau");
      const [weight, setWeight] = useState("18");
      return (
        <Stack gap={18} style={{ width: 300 }}>
          <TextField label="Name on the ticket" value={name} onChange={setName} limit={40} />
          <TextField label="Luggage" value={weight} onChange={setWeight} end="kg" inputMode="decimal" />
        </Stack>
      );
    },
    reads: "The label, the value, the help and the error. With `limit` it says how many letters are left, but only near the end.",
    yes: { say: "Make it as wide as what goes in.", Show() { return <TextField label="Postcode" value="1040" onChange={still} style={{ width: 90 }} />; } },
    no: { say: "Ask for a format that the machine could make itself.", Show() { return <TextField label="Phone (+NN NNN NNNNNN, no spaces)" value="0664 12 34" onChange={still} error="Wrong format." />; } },
  },
  TextArea: {
    when: "For more than one line. It grows with the text, up to `maxRows`.",
    Show() {
      const [note, setNote] = useState("Lower berth, please. I have a cello with me and it does not climb.");
      return <TextArea label="Note for the conductor" value={note} onChange={setNote} limit={200} style={{ width: 340 }} />;
    },
    keys: [["Enter", "Begins a new line"], ["Tab", "Goes on to the next field"]],
    reads: "As `TextField`, and that it has several lines.",
    yes: { say: "Say how long it may be when there is a limit.", Show() { return <TextArea label="Note" value="A window that opens." onChange={still} limit={200} />; } },
    no: { say: "Use it for a name or a number.", Show() { return <TextArea label="Seat" value="42" onChange={still} />; } },
  },
  PasswordField: {
    when: "For a secret somebody types. With `fresh` a password manager offers to make one.",
    Show() {
      const [secret, setSecret] = useState("seven sleepers");
      return <PasswordField label="Password" value={secret} onChange={setSecret} style={{ width: 280 }} />;
    },
    reads: "That it is a password. The eye is a button of its own, and the warning for Caps Lock is read when it appears.",
    yes: { say: "Say what it must be before it is typed.", Show() { return <PasswordField label="New password" fresh hint="Twelve letters or more. Three words are fine." value="" onChange={still} />; } },
    no: { say: "Ask for it twice. It can be looked at.", Show() { return <Stack><PasswordField label="Password" value="seven" onChange={still} /><PasswordField label="Password again" value="seven" onChange={still} /></Stack>; } },
  },
  SearchField: {
    when: "To narrow what is on the page, or to look for something. For commands use the `CommandPalette`.",
    Show() {
      const [query, setQuery] = useState("Vienna");
      return <SearchField label="Find a train" value={query} onChange={setQuery} found={3} placeholder="City or number" style={{ width: 280 }} />;
    },
    keys: [["Escape", "Empties it. When it is empty, Escape goes to what is around it"], ["Enter", "Calls `onSearch`"]],
    reads: "The label, and with `found` how many there are, a moment after the typing stops.",
    yes: { say: "Say how many were found.", Show() { return <SearchField label="Find" value="Florence" found={4} onChange={still} />; } },
    no: { say: "Leave an empty list without a word.", Show() { return <SearchField label="Find" value="Atlantis" onChange={still} />; } },
  },
  NumberField: {
    when: "For a number that people step or type. A phone number, a year or a card number is text: use a `TextField`.",
    Show() {
      const [minutes, setMinutes] = useState<number | null>(45);
      return <NumberField label="Change of trains" value={minutes} onChange={setMinutes} min={0} max={240} step={5} unit="min" style={{ width: 160 }} />;
    },
    keys: [["ArrowUp", "One step more"], ["ArrowDown", "One step less"], ["Shift ArrowUp", "Ten steps more"], ["Home", "The smallest, when there is one"], ["End", "The largest, when there is one"]],
    reads: "A number field with its value and unit, and the new value at each step.",
    yes: { say: "Name the unit in the field.", Show() { return <NumberField label="Weight" value={18} unit="kg" onChange={still} />; } },
    no: { say: "Use it for a number that is a name.", Show() { return <NumberField label="Card number" value={4242} onChange={still} />; } },
  },
  InputOTP: {
    when: "For a short code from a message or an app. The code can be pasted, and a phone offers it by itself.",
    Show() {
      const [code, setCode] = useState("482");
      return <InputOTP label="Code from the message" value={code} onChange={setCode} />;
    },
    keys: [["Backspace", "Takes the last one away"], ["ArrowLeft", "Goes back one place"]],
    reads: "One field with its label and what is typed so far, not six fields.",
    yes: { say: "Send it by itself when the last one is typed, with `onComplete`.", Show() { return <InputOTP label="Code" value="482913" onChange={still} />; } },
    no: { say: "Empty it when it was wrong. One digit may be all there is to change.", Show() { return <Field label="Code" error="Wrong. Type all of it again."><InputOTP value="" onChange={still} /></Field>; } },
  },
  TagField: {
    when: "For words of people's own. When they choose from a list, use a `Combobox` with `many`.",
    Show() {
      const [stops, setStops] = useState<readonly string[]>(["Salzburg", "Villach"]);
      return <Field label="Stops" hint="Enter or a comma ends one." style={{ width: 320 }}><TagField value={stops} onChange={setStops} /></Field>;
    },
    keys: [["Enter", "Ends the word"], ["Backspace", "In an empty field, goes to the last one, and then takes it away"], ["ArrowLeft", "From the start of the field to the words"]],
    reads: "The field, and each word as a button that takes it away. What was added or taken away is said.",
    yes: { say: "Say how one ends.", Show() { return <Field label="Stops" hint="Enter or a comma ends one."><TagField value={["Graz"]} onChange={still} /></Field>; } },
    no: { say: "Use it where only some words are right.", Show() { return <Field label="Class" error="There is no class called comfy."><TagField value={["comfy"]} onChange={still} /></Field>; } },
  },
  DropZone: {
    when: "For files. The button does the same as the dropping, since not everybody can drag.",
    Show() {
      const [files, setFiles] = useState<readonly DropFile[]>([{ id: "a", name: "passport.jpg", size: 1_840_000 }, { id: "b", name: "discount-card.pdf", progress: 0.4 }]);
      return (
        <DropZone
          label="Papers" many accept="image/*,.pdf" hint="Pictures or PDF, 10 MB at most" maxSize={10_000_000}
          files={files} onFiles={(added) => setFiles([...files, ...added.map((f) => ({ id: `${f.name}${f.lastModified}`, name: f.name, size: f.size }))])}
          onRemove={(id) => setFiles(files.filter((f) => f.id !== id))} style={{ width: 380 }}
        />
      );
    },
    keys: [["Enter", "On the button, opens the files of the machine"], ["Mod V", "Pastes a picture or a file"]],
    reads: "The button with its label and help. What was refused is said with the reason.",
    yes: { say: "Say what can be dropped before it is refused.", Show() { return <DropZone label="Photo" hint="PNG or JPEG, 5 MB at most" onFiles={still} />; } },
    no: { say: "Answer a wrong file with nothing but the word error.", Show() { return <DropZone label="Photo" onFiles={still} files={[{ id: "a", name: "me.heic", error: "Error" }]} />; } },
  },
  InputGroup: {
    parts: ["Input", "Area"],
    when: "To build a field of your own: a box with `Input` or `Area` in it and anything beside it. `TextField` is made from these.",
    Show() {
      const [text, setText] = useState("");
      return (
        <Field label="Leaving from" style={{ width: 300 }}>
          <InputGroup start={<SearchIcon />} end={<Button size="sm" variant="quiet" onClick={() => setText("Vienna Main Station")}>Nearest</Button>}>
            <Input value={text} onChange={setText} placeholder="Station" />
          </InputGroup>
        </Field>
      );
    },
    reads: "The `Input` with the name of the `Field` around it. The things beside it are read as what they are.",
    yes: { say: "Put it in a `Field`, so that it has a name.", Show() { return <Field label="Note"><InputGroup><Area value="A window seat" onChange={still} /></InputGroup></Field>; } },
    no: { say: "Fill the box until there is no room to write.", Show() { return <InputGroup start="From, or via," end={<Button size="sm">Nearest to me</Button>}><Input aria-label="Station" value="Vie" onChange={still} /></InputGroup>; } },
  },
  Label: {
    when: "For a name that stands apart from its control, as in a grid of settings. Everywhere else `Field` does it for you.",
    Show() {
      const [name, setName] = useState("Night desk");
      return (
        <Stack row gap={16}>
          <Label htmlFor="desk">Name of the desk</Label>
          <InputGroup><Input id="desk" value={name} onChange={setName} /></InputGroup>
        </Stack>
      );
    },
    reads: "As the name of the control that `htmlFor` points to. A press on it goes to the control.",
    yes: { say: "Point it to a control.", Show() { return <Stack row><Label htmlFor="a1">Platform</Label><InputGroup><Input id="a1" value="7" onChange={still} /></InputGroup></Stack>; } },
    no: { say: "Use it as a small heading.", Show() { return <Label>Your journeys this year</Label>; } },
  },
};
