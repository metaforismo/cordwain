import { useState } from "react";
import { Button, ButtonGroup, DownIcon, FilterIcon, IconButton, Kbd, Link, Menu, MoreIcon, PinIcon, PlusIcon, SearchIcon, Separator, Stack, Toggle, ToggleGroup, Toolbar, toast } from "cordwain";
import type { Pages } from "./type";

export const pages: Pages = {
  Button: {
    when: "For something that happens here. To go somewhere else, use a `Link`. One primary button on a screen says what comes next.",
    Show() {
      const [sending, setSending] = useState(false);
      const send = () => {
        setSending(true);
        setTimeout(() => {
          setSending(false);
          toast("Pattern sent", { kind: "success" });
        }, 1500);
      };
      return (
        <Stack row wrap>
          <Button variant="primary" busy={sending} onClick={send}>Send the pattern</Button>
          <Button icon={<PlusIcon />}>Add a pair</Button>
          <Button variant="quiet">Not now</Button>
          <Button variant="danger">Cancel order</Button>
        </Stack>
      );
    },
    keys: [["Enter", "Presses it"], ["Space", "Presses it when the key comes up"]],
    reads: "Its text and that it is a button. While `busy` it says so and does nothing twice, but keeps the focus. With `pressed` it says whether it is down.",
    yes: { say: "Say what happens, with a verb.", Show() { return <Stack row><Button variant="primary">Book the berth</Button><Button>Keep looking</Button></Stack>; } },
    no: { say: "Give two buttons the same weight, or call them yes and OK.", Show() { return <Stack row><Button variant="primary">OK</Button><Button variant="primary">Yes</Button></Stack>; } },
  },
  IconButton: {
    when: "For tools that people use all day and know by their sign. When there is room for a word, a `Button` with an icon is clearer.",
    Show() {
      return (
        <Stack row>
          <IconButton label="Search" shortcut="Mod K"><SearchIcon /></IconButton>
          <IconButton label="Add a train" variant="secondary"><PlusIcon /></IconButton>
          <IconButton label="More"><MoreIcon /></IconButton>
        </Stack>
      );
    },
    keys: [["Enter", "Presses it"], ["Space", "Presses it"]],
    reads: "The `label`, which is also the tooltip, and the keys from `shortcut`.",
    yes: { say: "Take signs that everybody knows, and few of them.", Show() { return <Stack row gap={4}><IconButton label="Search"><SearchIcon /></IconButton><IconButton label="Add"><PlusIcon /></IconButton></Stack>; } },
    no: { say: "Hide the one thing people came for behind a sign.", Show() { return <IconButton label="Pay" variant="primary"><DownIcon /></IconButton>; } },
  },
  ButtonGroup: {
    when: "For an action and its variations, or two directions of one thing. Buttons that only stand near each other need a `Stack`.",
    Show() {
      return (
        <ButtonGroup label="Send">
          <Button>Send tonight</Button>
          <Menu
            items={[{ label: "Send tomorrow at nine" }, { label: "Only save it" }]}
            trigger={(props) => <IconButton {...props} label="Other ways to send" variant="secondary"><DownIcon /></IconButton>}
          />
        </ButtonGroup>
      );
    },
    keys: [["Tab", "Goes from one button to the next"]],
    reads: "The group with its `label`, then each button.",
    yes: { say: "Join what is one decision.", Show() { return <ButtonGroup label="Zoom"><Button>Out</Button><Button>100 %</Button><Button>In</Button></ButtonGroup>; } },
    no: { say: "Join things that have nothing to do with each other.", Show() { return <ButtonGroup label="Things"><Button>Save</Button><Button variant="danger">Delete</Button></ButtonGroup>; } },
  },
  Toggle: {
    when: "For something that is on or off in a row of tools. In a list of settings a `Switch` with its sentence is clearer.",
    Show() {
      const [pinned, setPinned] = useState(true);
      return <Toggle pressed={pinned} onChange={setPinned} icon={<PinIcon />}>Keep on top</Toggle>;
    },
    keys: [["Enter", "Turns it on or off"], ["Space", "Turns it on or off"]],
    reads: "Its name, and pressed or not pressed. The name stays the same in both states.",
    yes: { say: "Keep the words and let the look change.", Show() { return <Toggle pressed onChange={() => undefined}>Late trains only</Toggle>; } },
    no: { say: "Change the words too. Then nobody knows if it says what is or what will be.", Show() { return <Toggle pressed onChange={() => undefined}>Do not show late trains only</Toggle>; } },
  },
  ToggleGroup: {
    when: "For up to seven things of one kind, of which any number can be on. When exactly one must be on, use `Segmented`.",
    Show() {
      const [days, setDays] = useState<readonly string[]>(["Fri", "Sat"]);
      return <ToggleGroup label="Nights" many options={["Thu", "Fri", "Sat", "Sun"].map((day) => ({ value: day, label: day }))} value={days} onChange={setDays} />;
    },
    keys: [["Tab", "Into the group and out of it, as one stop"], ["ArrowRight", "To the next one"], ["Space", "Turns it on or off"]],
    reads: "The group with its `label`, then each one with pressed or not pressed.",
    yes: { say: "Keep the words short and of one kind.", Show() { return <ToggleGroup label="Berths" many options={["Lower", "Middle", "Upper"].map((v) => ({ value: v, label: v }))} value={["Lower"]} onChange={() => undefined} />; } },
    no: { say: "Put a dozen of them in a row. Use a `Select` with `many`.", Show() { return <ToggleGroup label="Hours" many options={["18", "19", "20", "21", "22", "23", "0", "1", "2"].map((v) => ({ value: v, label: v }))} value={["21"]} onChange={() => undefined} />; } },
  },
  Toolbar: {
    when: "For the tools of one thing: a drawing, a text, a table. It holds buttons, toggles, menus and selects.",
    Show() {
      const [grid, setGrid] = useState(true);
      return (
        <Toolbar label="Drawing tools">
          <IconButton label="Add a piece"><PlusIcon /></IconButton>
          <IconButton label="Filter"><FilterIcon /></IconButton>
          <Separator upright />
          <Toggle label="Pin the grid" pressed={grid} onChange={setGrid} icon={<PinIcon />} />
          <Separator upright />
          <Button variant="quiet">Check the drawing</Button>
        </Toolbar>
      );
    },
    keys: [["Tab", "Into the bar and out of it, as one stop"], ["ArrowRight", "To the next tool"], ["Home", "To the first"], ["End", "To the last"]],
    reads: "A toolbar with its `label`, then the tool that has the focus.",
    yes: { say: "Keep the most used tools here, the rest in a menu.", Show() { return <Toolbar label="Tools"><IconButton label="Add"><PlusIcon /></IconButton><IconButton label="More"><MoreIcon /></IconButton></Toolbar>; } },
    no: { say: "Put the main action of the page among the tools.", Show() { return <Toolbar label="Tools"><IconButton label="Filter"><FilterIcon /></IconButton><Button variant="primary">Publish the site</Button></Toolbar>; } },
  },
  Link: {
    parts: ["Anchor", "LinkProvider"],
    when: "For going to another place, inside a sentence or alone. `LinkProvider` gives every link of the kit the router of your app, and `Anchor` is a link without a look for your own parts.",
    Show() {
      return (
        <p style={{ maxWidth: 420, margin: 0 }}>
          The night train leaves from <Link href="#platform">platform 7</Link>. The <Link href="https://example.com" external>rules for bicycles</Link> are those of the railway.
        </p>
      );
    },
    keys: [["Enter", "Goes there"], ["Mod Enter", "Opens it in a new tab"]],
    reads: "Its text and that it is a link. With `external` it adds that it opens in a new tab.",
    yes: { say: "Let the words say where it goes.", Show() { return <span>See the <Link href="#prices">prices for groups</Link>.</span>; } },
    no: { say: "Call it here, or underline what is not a link.", Show() { return <span>For the prices click <Link href="#prices">here</Link>.</span>; } },
  },
  Kbd: {
    when: "To show keys beside what they do. It writes them in the signs of the machine: on a Mac `Mod` is the command key, elsewhere it is Ctrl.",
    Show() {
      return <Stack row gap={20}><Kbd keys="Mod K" /><Kbd keys="Mod Shift P" /><Kbd keys="G, then T" /></Stack>;
    },
    reads: "The names of the keys in words, such as Command K.",
    yes: { say: "Show it where the action is.", Show() { return <Stack row><span>Find a train</span><Kbd keys="Mod K" /></Stack>; } },
    no: { say: "Write the keys of one machine by hand.", Show() { return <span>Find a train (CMD+K)</span>; } },
  },
};
