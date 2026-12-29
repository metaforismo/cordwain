import { useState } from "react";
import { AlertDialog, Avatar, Button, Card, CommandPalette, ContextMenu, DateField, Dialog, Field, HoverCard, IconButton, InfoIcon, Link, Menu, Menubar, MoreIcon, Popover, Sheet, Stack, TextField, Toaster, toast, Tooltip, type MenuItem } from "cordwain";
import type { Pages } from "./type";

const still = () => undefined;

export const pages: Pages = {
  Dialog: {
    when: "For one question or one short task that has to be finished before going on. When people need to see the page beside it, use a `Popover` or a `Sheet`.",
    Show() {
      const [open, setOpen] = useState(false);
      const [day, setDay] = useState<string | null>("2027-01-22");
      const close = () => setOpen(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Change the night</Button>
          <Dialog
            open={open} onClose={close} title="Change the night" description="Your berth on 15 January is given back. The price stays the same."
            footer={<><Button onClick={close}>Keep the 15th</Button><Button variant="primary" onClick={close}>Change it</Button></>}
          >
            <Field label="New night"><DateField value={day} onChange={setDay} /></Field>
          </Dialog>
        </>
      );
    },
    keys: [["Escape", "Closes it. With `dismissable={false}` it does not"], ["Tab", "Goes round inside it"]],
    reads: "A dialog with its title and description. The page behind it cannot be reached. The focus goes back to what opened it.",
    yes: { say: "Let the buttons say what each of them does.", Show() { return <Card title="Change the night" footer={<><Button size="sm">Keep the 15th</Button><Button size="sm" variant="primary">Change it</Button></>}>Your berth on 15 January is given back.</Card>; } },
    no: { say: "Ask are you sure, with yes and no.", Show() { return <Card title="Are you sure?" footer={<><Button size="sm">No</Button><Button size="sm" variant="primary">Yes</Button></>}>This action needs your confirmation.</Card>; } },
  },
  AlertDialog: {
    when: "For the last question before something that cannot be taken back. When it can be taken back, do it and offer to undo it in a toast.",
    Show() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button variant="danger" onClick={() => setOpen(true)}>Cancel the journey</Button>
          <AlertDialog
            open={open} onClose={() => setOpen(false)} danger title="Cancel the journey to Florence?" description="It leaves in less than a day, so € 40 of € 258 cannot be given back."
            confirm="Cancel the journey" cancel="Keep it" onConfirm={() => new Promise((done) => setTimeout(done, 900))}
          />
        </>
      );
    },
    keys: [["Escape", "Closes it, nothing happens"], ["Enter", "Presses the button with the focus, which is the harmless one"]],
    reads: "An alert dialog with its title and text at once.",
    yes: { say: "Say what is lost, in numbers.", Show() { return <Card title="Cancel the journey?" footer={<><Button size="sm">Keep it</Button><Button size="sm" variant="danger">Cancel the journey</Button></>}>€ 40 of € 258 cannot be given back.</Card>; } },
    no: { say: "Use it for good news.", Show() { return <Card title="Saved" footer={<Button size="sm" variant="primary">OK</Button>}>Your changes have been saved.</Card>; } },
  },
  Sheet: {
    when: "On a phone for what a dialog or a menu would be on a desk, from below. On a wide screen for details beside a list, from the side.",
    Show() {
      const [open, setOpen] = useState<"" | "below" | "side">("");
      const close = () => setOpen("");
      return (
        <Stack row>
          <Button onClick={() => setOpen("below")}>From below</Button>
          <Button onClick={() => setOpen("side")}>From the side</Button>
          <Sheet open={open === "below"} onClose={close} title="Stops of NJ 40" stops={[0.5, 1]}>
            {["Vienna, 19:23", "Leoben, 21:14", "Klagenfurt, 23:02", "Villach, 23:41", "Bologna, 4:52", "Florence, 6:18"].map((stop) => <p key={stop}>{stop}</p>)}
          </Sheet>
          <Sheet open={open === "side"} onClose={close} side="end" title="Berth 42" description="Lower berth, carriage 306" footer={<Button variant="primary" onClick={close}>Done</Button>}>
            <TextField label="Name on the door" value="Moreau" onChange={() => undefined} />
          </Sheet>
        </Stack>
      );
    },
    keys: [["Escape", "Closes it"], ["Tab", "Goes round inside it"]],
    reads: "A dialog with its title. A finger can pull it down, stop it half way and throw it out; the button to close does the same.",
    yes: { say: "Let it rest half open when the page behind matters.", Show() { return <Card title="Stops" description="Half open, the map stays in sight.">Vienna, 19:23</Card>; } },
    no: { say: "Open a second sheet over the first.", Show() { return <Stack gap={4}><Card title="Stops">Vienna</Card><Card title="Stop">Platform 7</Card></Stack>; } },
  },
  Popover: {
    when: "For a few fields or facts that belong to one thing on the page. For a list of actions use a `Menu`, for one line of help a `Tooltip`.",
    Show() {
      const [minutes, setMinutes] = useState("30");
      return (
        <Popover label="Wake me" trigger={(props) => <Button {...props}>Wake me</Button>}>
          {(close) => (
            <Stack gap={14} style={{ width: 230 }}>
              <TextField label="Before Florence" value={minutes} onChange={setMinutes} end="min" inputMode="numeric" />
              <Button variant="primary" onClick={close}>Set it</Button>
            </Stack>
          )}
        </Popover>
      );
    },
    keys: [["Enter", "Opens it, and the focus goes in"], ["Escape", "Closes it, and the focus goes back"]],
    reads: "The button and whether it is open, then a dialog with its label. The page stays in reach.",
    yes: { say: "Keep it to one small thing.", Show() { return <Card><TextField label="Before Florence" value="30" end="min" onChange={still} /></Card>; } },
    no: { say: "Put a whole form in it. That is a page, or a dialog.", Show() { return <Card><Stack gap={8}><TextField label="Name" value="" onChange={still} /><TextField label="Street" value="" onChange={still} /><TextField label="City" value="" onChange={still} /></Stack></Card>; } },
  },
  HoverCard: {
    when: "For a first look at what a link leads to. Everything in it has to be on the page behind the link too, since a finger cannot hover.",
    Show() {
      return (
        <HoverCard trigger={(props) => <Link href="#livia" {...props}>Livia Brandt</Link>}>
          <Stack row gap={12} align="start">
            <Avatar name="Livia Brandt" size={40} present />
            <div style={{ width: 200 }}><strong>Livia Brandt</strong><br />Conductor of NJ 40. In carriage 306 until Villach.</div>
          </Stack>
        </HoverCard>
      );
    },
    keys: [["Tab", "To the link, and the card opens"], ["Escape", "Closes it"]],
    reads: "Only the link. The card is a shortcut for eyes, and says nothing that the page behind it does not.",
    yes: { say: "Show who or what it is, in one look.", Show() { return <Card><Stack row><Avatar name="Livia Brandt" size={32} /><span>Conductor of NJ 40</span></Stack></Card>; } },
    no: { say: "Put the only way to something into it.", Show() { return <Card><Button variant="danger">Dismiss Livia</Button></Card>; } },
  },
  Tooltip: {
    when: "For one line about a control that shows no words. What people must know to go on belongs on the page.",
    Show() {
      return <Tooltip text="Counted when the doors close">{(props) => <IconButton {...props} label="About this number" tooltip={false}><InfoIcon /></IconButton>}</Tooltip>;
    },
    keys: [["Tab", "To the control, and it opens"], ["Escape", "Closes it"]],
    reads: "The control, and the text as its description, or as its name with `isLabel`.",
    yes: { say: "Keep it to a few words.", Show() { return <Card>Counted when the doors close</Card>; } },
    no: { say: "Hide an error or a rule in it.", Show() { return <Card>Passwords need twelve letters, one of them large, one number, and no part of your name.</Card>; } },
  },
  Menu: {
    when: "For things to do, behind one button. To choose a value use a `Select`, to go to pages a `NavigationMenu`.",
    Show() {
      const [late, setLate] = useState(true);
      const items: readonly MenuItem[] = [
        { label: "Write to the passengers", shortcut: "Mod M", onSelect: () => toast("Opened a new message") },
        { label: "Hold the connection", items: [{ label: "Five minutes" }, { label: "Ten minutes" }] },
        { label: "Show late trains first", checked: late, onSelect: () => setLate(!late) },
        { type: "separator" },
        { label: "Take the train out", danger: true },
      ];
      return <Menu items={items} trigger={(props) => <Button {...props}>NJ 40</Button>} />;
    },
    keys: [["ArrowDown", "Opens it, and goes to the next one"], ["ArrowRight", "Into a menu inside"], ["ArrowLeft", "Back out of it"], ["Enter", "Does it"], ["Escape", "Closes one level"], ["A to Z", "Goes to what begins with these letters"]],
    reads: "The button and that it opens a menu, then each item with its place, its tick and its keys. A mouse can press, slide and let go on an item.",
    yes: { say: "Put what destroys last, behind a line.", Show() { return <Button aria-hidden>NJ 40</Button>; } },
    no: { say: "Hide the only action of a page in it.", Show() { return <IconButton label="More"><MoreIcon /></IconButton>; } },
  },
  ContextMenu: {
    when: "As a second way to what can be done with a thing. The same actions must be somewhere in sight too, since nobody is told that it is there.",
    Show() {
      return (
        <ContextMenu label="Train NJ 40" items={[{ label: "Open" }, { label: "Copy the number", shortcut: "Mod C" }, { type: "separator" }, { label: "Take it out", danger: true }]}>
          {(props) => <div {...props}><Card title="NJ 40 to Florence" description="Right click, or press for a while." sunk /></div>}
        </ContextMenu>
      );
    },
    keys: [["Shift F10", "Opens it at what has the focus"], ["ArrowDown", "To the next one"], ["Escape", "Closes it"]],
    reads: "A menu with its label, as `Menu` does.",
    yes: { say: "Offer the same things on a button.", Show() { return <Card title="NJ 40" aside={<IconButton size="sm" label="More"><MoreIcon /></IconButton>} />; } },
    no: { say: "Make it the only way to something.", Show() { return <Card title="NJ 40" description="Right click for everything." />; } },
  },
  Menubar: {
    when: "For apps with many commands, as on a desk: an editor, a drawing tool. A site has a `NavigationMenu`.",
    Show() {
      return (
        <Menubar label="Timetable" menus={[
          { label: "File", items: [{ label: "New timetable", shortcut: "Mod N" }, { label: "Open", shortcut: "Mod O" }] },
          { label: "Edit", items: [{ label: "Undo", shortcut: "Mod Z" }, { label: "Move all by five minutes" }] },
          { label: "View", items: [{ label: "Night only", checked: true }, { label: "Freight", checked: false }] },
        ]} />
      );
    },
    keys: [["ArrowRight", "To the next menu, and opens it when one is open"], ["ArrowDown", "Opens it"], ["Escape", "Closes it"]],
    reads: "A menu bar with its label, then each menu and whether it is open.",
    yes: { say: "Keep the order people know: file, edit, view.", Show() { return <Menubar label="App" menus={[{ label: "File", items: [] }, { label: "Edit", items: [] }, { label: "View", items: [] }]} />; } },
    no: { say: "Use it for the pages of a site.", Show() { return <Menubar label="App" menus={[{ label: "About us", items: [] }, { label: "Prices", items: [] }]} />; } },
  },
  CommandPalette: {
    when: "For apps that people use all day. It is a fast way to what is also in menus, never the only one.",
    Show() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Open the commands</Button>
          <CommandPalette open={open} onClose={() => setOpen(false)} commands={[
            { id: "late", label: "Show late trains", group: "Go to", shortcut: "Mod L", run: () => toast("Late trains") },
            { id: "map", label: "Show the map", group: "Go to", keywords: "track line", run: () => toast("The map") },
            { id: "hold", label: "Hold a connection", group: "Tonight", keywords: "wait", run: () => toast("Which one?") },
          ]} />
        </>
      );
    },
    keys: [["ArrowDown", "The next one"], ["Enter", "Does it"], ["Escape", "Closes it"]],
    reads: "A field with a list. The one the arrow keys are on is read, and how many there are.",
    yes: { say: "Give it the words people would type, with `keywords`.", Show() { return <TextField label="Command" value="wait" onChange={still} hint="Finds: Hold a connection" />; } },
    no: { say: "Fill it with things nobody does twice.", Show() { return <TextField label="Command" value="imprint" onChange={still} />; } },
  },
  Toaster: {
    when: "For what has just happened and needs no answer. Put one `Toaster` into the app and call `toast()` from anywhere. An error that stops people belongs where it happened.",
    Show() {
      const cancel = () => toast("Journey cancelled", { kind: "success", detail: "€ 218 are on their way back.", action: { label: "Undo", run: () => toast("Your berth is yours again") } });
      return (
        <Stack row>
          <Button onClick={cancel}>Cancel the journey</Button>
          <Button onClick={() => toast("The ticket could not be sent", { kind: "error", detail: "The connection broke. It is tried again in a minute." })}>Send the ticket</Button>
          <Toaster />
        </Stack>
      );
    },
    keys: [["F6", "To the newest toast, and back"], ["Tab", "To its buttons"]],
    reads: "The text when it appears, without taking the focus. It waits while the pointer or the focus is on it, and a finger or mouse can throw it away.",
    yes: { say: "Offer to undo it.", Show() { return <Card description="€ 218 are on their way back." title="Journey cancelled" aside={<Button size="sm">Undo</Button>} />; } },
    no: { say: "Tell what everybody can see already.", Show() { return <Card title="Page loaded" />; } },
  },
};
