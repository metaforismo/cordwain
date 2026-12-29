import { useRef, useState, type ComponentType } from "react";
import {
  Button, Checkbox, closeToast, CommandPalette, ContextMenu, Dialog, Field, IconButton, List, Menu, NumberField, Popover, Segmented, Select, setTheme, Sheet, Slider, Splitter, style, Switch,
  Tabs, Theme, toast, Toaster, Tooltip, Tree, useTheme, VirtualList, type MenuItem, type TreeNode,
} from "cordwain";
import { DATA } from "./data";
import { DATES } from "./dates";
import { FORMS } from "./forms";
import { MOTION } from "./motion";
import { NAVIGATION } from "./navigation";
import { REST } from "./rest";
import { log } from "./log";


const MENU: readonly MenuItem[] = [
  { label: "Rename", onSelect: () => log("rename") },
  { label: "Duplicate", onSelect: () => log("duplicate") },
  { label: "Locked", disabled: true, onSelect: () => log("locked") },
  { label: "Share", items: [{ label: "Copy link", onSelect: () => log("copy") }, { label: "People", items: [{ label: "Mira", onSelect: () => log("mira") }] }] },
  { type: "separator" },
  { label: "Delete", danger: true, onSelect: () => log("delete") },
];

function Menus() {
  const [grid, setGrid] = useState(false);
  return (
    <div {...style({ display: "flex", gap: 12 })}>
      <Menu items={[...MENU, { label: "Grid", checked: grid, keepOpen: true, onSelect: () => setGrid(!grid) }]} trigger={(p) => <Button {...p}>Actions</Button>} />
      <Button onClick={() => log("beside")}>Beside</Button>
      <ContextMenu label="Canvas" items={MENU}>{(p) => <div tabIndex={0} {...p} {...style({ w: 300, h: 200, border: "line" })}>Canvas</div>}</ContextMenu>
    </div>
  );
}

const FRUIT = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry", "Fig", "Grape"].map((label) => ({ value: label.toLowerCase(), label, disabled: label === "Fig" }));
function Selects() {
  const [fruit, setFruit] = useState<string | null>("banana");
  return (
    <form {...style({ display: "grid", gap: 12, w: 240 })}>
      <Field label="Fruit" hint="Pick one."><Select name="fruit" options={FRUIT} value={fruit} onChange={(v) => { log("fruit", v); setFruit(v); }} /></Field>
      <Button>After</Button>
    </form>
  );
}

function Numbers() {
  const [width, setWidth] = useState<number | null>(100);
  const [small, setSmall] = useState<number | null>(0.5);
  return (
    <div {...style({ display: "grid", gap: 12, w: 240 })}>
      <Field label="Width"><NumberField mark="W" unit="pt" min={0} max={200} value={width} onChange={(v) => { log("width", v); setWidth(v); }} onCommit={(v) => log("commit", v)} /></Field>
      <Field label="Opacity"><NumberField min={0} max={1} step={0.1} value={small} onChange={setSmall} /></Field>
      <Button>After</Button>
    </div>
  );
}

function Dialogs() {
  const [open, setOpen] = useState<string[]>([]);
  const close = (name: string) => () => { log("close", name); setOpen((o) => o.filter((n) => n !== name)); };
  const [name, setName] = useState("Weather");
  return (
    <div {...style({ h: 3000 })}>
      <Button onClick={() => setOpen(["one"])}>Open</Button> <Button onClick={() => setOpen(["ask"])}>Ask</Button> <Button onClick={() => setOpen(["sheet"])}>Sheet</Button> <Button onClick={() => setOpen(["side"])}>Side</Button> <Button onClick={() => setOpen(["stops"])}>Stops</Button> <Button onClick={() => setOpen(["gone"])}>Gone</Button>
      {open.includes("gone") && <Dialog open onClose={close("gone")} title="Drawn only while open"><Button>In it</Button></Dialog>}
      <Dialog open={open.includes("one")} onClose={close("one")} title="Rename" description="New name." footer={<Button variant="primary" onClick={close("one")}>Save</Button>}>
        <Field label="Name" value={name} onChange={setName} />
        <Select label="Fruit" options={FRUIT} value="banana" onChange={(v) => log("fruit", v)} />
        <NumberField label="Size" value={3} onChange={() => undefined} />
        <Tooltip text="More about it">{(p) => <Button {...p} onClick={() => setOpen((o) => [...o, "two"])}>Second</Button>}</Tooltip>
        <Dialog open={open.includes("two")} onClose={close("two")} title="On top" width={300}><Button>Inside</Button></Dialog>
      </Dialog>
      <Dialog open={open.includes("ask")} onClose={close("ask")} dismissable={false} title="Delete it?" footer={<><Button onClick={close("ask")}>Keep</Button><Button variant="danger" onClick={close("ask")}>Delete</Button></>} />
      <Sheet open={open.includes("sheet")} onClose={close("sheet")} title="Add"><p>Below</p></Sheet>
      <Sheet open={open.includes("stops")} onClose={close("stops")} title="Layers" stops={[0.4, 1]}>{Array.from({ length: 60 }, (_, i) => <p key={i}>Layer {i + 1}</p>)}</Sheet>
      <Sheet side="end" open={open.includes("side")} onClose={close("side")} title="Inspector"><p>Side</p></Sheet>
    </div>
  );
}

function Popovers() {
  return (
    <div {...style({ display: "flex", gap: 12 })}>
      <Popover label="Size" trigger={(p) => <Button {...p}>Change</Button>}>
        {(close) => <><Select label="Fruit" options={FRUIT} value="banana" onChange={(v) => log("fruit", v)} /><Button onClick={close}>Done</Button></>}
      </Popover>
      <Button onClick={() => log("beside")}>Beside</Button>
      <IconButton label="Search" shortcut="Mod K">S</IconButton>
      <Tooltip text="Runs it again">{(p) => <Button {...p}>Rerun</Button>}</Tooltip>
    </div>
  );
}

function Choices() {
  const [device, setDevice] = useState("phone");
  const [tab, setTab] = useState("logs");
  const [on, setOn] = useState(false);
  const [some, setSome] = useState(false);
  const [volume, setVolume] = useState(40);
  return (
    <div {...style({ display: "grid", gap: 16, w: 400, justifyItems: "start" })}>
      <Segmented label="Device" value={device} onChange={(v) => { log("device", v); setDevice(v); }} options={[{ value: "phone", label: "Phone" }, { value: "watch", label: "Watch", disabled: true }, { value: "pad", label: "Pad" }, { value: "both", label: "Both" }]} />
      <div {...style({ w: "100%" })}><Tabs label="Panel" value={tab} onChange={setTab} tabs={[{ value: "logs", label: "Logs", content: "Log lines" }, { value: "net", label: "Network", content: "Requests" }, { value: "off", label: "Off", disabled: true }, { value: "tree", label: "Layers", content: "Tree" }]} /></div>
      <Switch checked={on} onChange={(v) => { log("switch", v); setOn(v); }}>Motion</Switch>
      <Checkbox checked={some} mixed={!some} onChange={(v) => { log("check", v); setSome(v); }}>Some</Checkbox>
      <Switch checked={false} disabled onChange={() => log("never")}>Locked</Switch>
      <Slider label="Volume" value={volume} onChange={setVolume} onCommit={(v) => log("commit", v)} format={(v) => `${v} %`} />
      <Button busy onClick={() => log("busy")}>Busy</Button>
    </div>
  );
}

function Fields() {
  const [mail, setMail] = useState("a@");
  return (
    <div {...style({ w: 240 })}>
      <Field label="Email" hint="For the receipt." error={mail.endsWith(".com") ? null : "Add the part after the @."} value={mail} onChange={setMail} />
      <Field label="Notes" multiline value="" onChange={() => undefined} />
    </div>
  );
}

const MANY = Array.from({ length: 10_000 }, (_, i) => ({ id: `r${i}`, label: i === 7000 ? "Zebra" : `Row ${i + 1}` }));
const FILES: readonly TreeNode[] = [
  { id: "src", label: "src", children: [{ id: "app", label: "App.swift" }, { id: "views", label: "Views", children: [{ id: "home", label: "Home.swift" }] }] },
  { id: "readme", label: "README" },
];
function Lists() {
  const [row, setRow] = useState<string | null>(null);
  const [file, setFile] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  return (
    <div {...style({ display: "flex", gap: 12 })}>
      <List {...style({ w: 200, h: 300 })} label="Rows" items={MANY} itemKey={(r) => r.id} itemLabel={(r) => r.label} isDisabled={(r) => r.id === "r2"} selected={row} onSelect={(r) => { log("row", r.id); setRow(r.id); }} />
      <Tree {...style({ w: 200, h: 300 })} label="Files" nodes={FILES} expanded={open} onExpandedChange={setOpen} selected={file} onSelect={(n) => { log("file", n.id); setFile(n.id); }} />
      <VirtualList {...style({ w: 200, h: 300 })} label="Log" count={10_000} rowHeight={(i) => (i % 2 ? 20 : 40)} render={(i) => `Line ${i}`} />
    </div>
  );
}

function Palette() {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(false);
  const commands = [
    { id: "shot", label: "Take screenshot", group: "Device", run: () => log("shot") },
    { id: "start", label: "Start session", group: "Device", run: () => log("start") },
    { id: "off", label: "Locked command", disabled: true, run: () => log("off") },
    { id: "ask", label: "Delete project", keywords: "remove", run: () => setDialog(true) },
    ...Array.from({ length: 500 }, (_, i) => ({ id: `n${i}`, label: `Number ${i}`, run: () => log("n", i) })),
  ];
  return (
    <>
      <Button onClick={() => setOpen(true)}>Commands</Button>
      <CommandPalette open={open} onClose={() => setOpen(false)} commands={commands} />
      <Dialog open={dialog} onClose={() => setDialog(false)} title="Delete it?"><Button>Yes</Button></Dialog>
    </>
  );
}

function Toasts() {
  const [dialog, setDialog] = useState(false);
  return (
    <>
      <Button onClick={() => toast("Saved", { duration: 600 })}>Save</Button>
      <Button onClick={() => toast("Closed", { id: "one", duration: Infinity, action: { label: "Undo", run: () => log("undo") } })}>Close it</Button>
      <Button onClick={() => { for (let i = 0; i < 5; i++) toast(`Many ${i}`, { duration: Infinity }); }}>Many</Button>
      <Button onClick={() => closeToast()}>Clear</Button>
      <Button onClick={() => setDialog(true)}>Dialog</Button>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="Over"><Button onClick={() => toast("From dialog", { duration: Infinity })}>Tell</Button></Dialog>
      <Toaster />
    </>
  );
}

function Splitters() {
  const [size, setSize] = useState(200);
  return (
    <div {...style({ w: 600, h: 200 })}>
      <Splitter label="Files" size={size} defaultSize={200} min={100} max={400} rest={150} onChange={(v) => { log("size", v); setSize(v); }}>
        <div>First</div><div>Second</div>
      </Splitter>
    </div>
  );
}

let renders = 0;
function Counted() {
  renders++;
  (window as unknown as { renders: number }).renders = renders;
  return <Button>Counted</Button>;
}
const Name = () => <p {...style({ m: 0 })}>{`Theme ${useTheme()}`}</p>;
const swatch = style({ size: 20, bg: { default: "base", dark: "danger", light: "success" } });
function Themes() {
  return (
    <>
      <Counted />
      <Button onClick={() => setTheme("dark")}>Dark</Button>
      <Button onClick={() => setTheme("light")}>Light</Button>
      <Button onClick={() => setTheme("system")}>System</Button>
      <Name />
      <div id="out" {...swatch} />
      <Theme name="dark"><div id="in1" {...swatch} /><Theme name="light"><div id="in2" {...swatch} /><Theme name="dark"><div id="in3" {...swatch} /></Theme></Theme></Theme>
    </>
  );
}

/** One of everything the styles can do, for comparing the three ways to make them. */
function Styles() {
  const [n, setN] = useState(3);
  const wide = n > 3;
  const box = useRef<HTMLDivElement>(null);
  const shared = style({ p: 8, color: "ink", bg: "raised" });
  return (
    <div {...style({ container: true, w: 500 })}>
      <div ref={box} id="a" {...style({ px: 4, py: "md", bg: "accent", color: { default: "ink", hover: "danger" }, r: "md" })}>A</div>
      <div id="b" {...style({ p: 10, ps: 20, w: n * 10, border: "line", opacity: n / 10 })}>B</div>
      <div id="c" {...style({ ps: 20, p: 10, h: wide ? 40 : 30, m: { default: 1, md: 2, xl: 3, "<640": 4 } })}>C</div>
      <div id="d" {...style(shared, { p: 2 }, wide && { color: "accent" })}>D</div>
      <div id="e" {...style({ p: 2 }, shared, { ms: { default: 5, rtl: 9 }, bg: { default: "well", "@>=300": "overlay" } })}>E</div>
      <div id="f" {...style({ flex: 1, truncate: true, text: "title", animation: "spin 1s linear infinite paused", "::before": { content: "x", color: { default: "info", dark: "warning" } } })}>F</div>
      <Button id="g" {...style({ px: 40, bg: "warning" })}>G</Button>
      <div id="h" {...style({ transition: "opacity", duration: { default: "slow", reduced: "press" }, translate: `${n}px 0`, shadow: "float", "--mine": n })}>H</div>
      <button type="button" id="more" onClick={() => setN(n + 1)}>More</button>
    </div>
  );
}

export const FIXTURES: Readonly<Record<string, ComponentType>> = {
  menu: Menus, select: Selects, number: Numbers, dialog: Dialogs, popover: Popovers, choice: Choices, field: Fields, list: Lists, palette: Palette, toast: Toasts, splitter: Splitters, theme: Themes, styles: Styles,
  ...DATA,
  ...DATES,
  ...FORMS,
  ...MOTION,
  ...NAVIGATION,
  ...REST,
};
