import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  Avatar, Button, Checkbox, ContextMenu, Dialog, EmptyState, Field, IconButton, Kbd, List, Menu, NumberField, Popover, Segmented, Select, Sheet, Slider, Splitter,
  StatusDot, style, Switch, Tabs, toast, Tooltip, Tree, VirtualList, type MenuItem, type Status, type TreeNode,
} from "cordwain";
import { CheckIcon, CrossIcon, InfoIcon, SearchIcon, UpDownIcon } from "../packages/cordwain/src/components/icons";

/** One state, or a few that belong together, with its name. */
const Row = ({ name, children, wide = false }: { readonly name: string; readonly children: ReactNode; readonly wide?: boolean }) => (
  <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", md: "112px minmax(0, 1fr)" }, gapX: 16, gapY: 6, alignItems: wide ? "start" : "center" })}>
    <div {...style({ text: "caption", color: "ink-tertiary" })}>{name}</div>
    <div {...style({ display: wide ? "grid" : "flex", flexWrap: "wrap", alignItems: wide ? "stretch" : "center", gap: 12, minW: 0 })}>{children}</div>
  </div>
);
const narrow = style({ maxW: 280, w: "100%" });

function Buttons() {
  const [busy, setBusy] = useState(false);
  const [bold, setBold] = useState(true);
  return (
    <>
      <Row name="Variants">
        <Button variant="primary">Start session</Button>
        <Button>Take screenshot</Button>
        <Button variant="quiet">Reset</Button>
        <Button variant="danger">Delete project</Button>
      </Row>
      <Row name="Sizes">
        <Button size="sm">Small</Button>
        <Button>Normal</Button>
        <Button size="lg">Large</Button>
      </Row>
      <Row name="With icons">
        <Button icon={<CheckIcon />}>Approve</Button>
        <Button variant="quiet" iconEnd={<UpDownIcon />}>iPhone 17</Button>
      </Row>
      <Row name="Disabled">
        <Button variant="primary" disabled>Start session</Button>
        <Button disabled>Take screenshot</Button>
        <Button variant="quiet" disabled>Reset</Button>
      </Row>
      <Row name="Busy">
        <Button variant="primary" busy>Start session</Button>
        <Button busy={busy} onClick={() => {
          setBusy(true);
          setTimeout(() => setBusy(false), 1500);
        }}>Press to wait</Button>
      </Row>
      <Row name="Stays down">
        <Button pressed={bold} onClick={() => setBold(!bold)}>Outlines</Button>
        <Button pressed={!bold} onClick={() => setBold(!bold)} variant="quiet">Grid</Button>
      </Row>
      <Row name="Icon buttons">
        <IconButton label="Search" shortcut="Mod K"><SearchIcon /></IconButton>
        <IconButton label="About" variant="secondary"><InfoIcon /></IconButton>
        <IconButton label="Inspect" pressed><SearchIcon /></IconButton>
        <IconButton label="Close" disabled><CrossIcon /></IconButton>
        <IconButton label="Close" size="sm"><CrossIcon /></IconButton>
        <IconButton label="Close" size="lg"><CrossIcon /></IconButton>
      </Row>
    </>
  );
}

const DEVICES = [
  { value: "phone", label: "iPhone" },
  { value: "pad", label: "iPad" },
  { value: "watch", label: "Watch", disabled: true },
  { value: "both", label: "Side by side" },
] as const;

function Choices() {
  const [device, setDevice] = useState<(typeof DEVICES)[number]["value"]>("phone");
  const [tab, setTab] = useState("logs");
  const [on, setOn] = useState(true);
  const [some, setSome] = useState(false);
  const [volume, setVolume] = useState(40);
  const [size, setSize] = useState(3);
  return (
    <>
      <Row name="Segmented"><Segmented label="Device" options={DEVICES} value={device} onChange={setDevice} /></Row>
      <Row name="Small, disabled">
        <Segmented size="sm" label="Device" options={DEVICES} value={device} onChange={setDevice} />
        <Segmented size="sm" label="Device" options={DEVICES} value={device} onChange={setDevice} disabled />
      </Row>
      <Row name="Tabs" wide>
        <div {...style({ border: "line", r: "sm", overflow: "hidden" })}>
          <Tabs label="Panel" value={tab} onChange={setTab} tabs={[
            { value: "logs", label: "Logs", badge: 12, content: <p {...style({ m: 0, p: 12 })}>Twelve lines since the start.</p> },
            { value: "network", label: "Network", content: <p {...style({ m: 0, p: 12 })}>No requests yet.</p> },
            { value: "layers", label: "Layers", content: <p {...style({ m: 0, p: 12 })}>Forty-one layers.</p> },
            { value: "off", label: "Profiler", disabled: true },
          ]} />
        </div>
      </Row>
      <Row name="Switch">
        <Switch checked={on} onChange={setOn}>Reduce motion</Switch>
        <Switch checked={!on} onChange={(v) => setOn(!v)} aria-label="Other way round" />
        <Switch checked onChange={() => undefined} disabled>Locked on</Switch>
        <Switch checked={false} onChange={() => undefined} disabled>Locked off</Switch>
      </Row>
      <Row name="Checkbox">
        <Checkbox checked={on} onChange={setOn}>Show hidden files</Checkbox>
        <Checkbox checked={some} mixed={!some} onChange={setSome}>Some of them</Checkbox>
        <Checkbox checked={false} onChange={() => undefined}>Off</Checkbox>
        <Checkbox checked onChange={() => undefined} disabled>Locked</Checkbox>
      </Row>
      <Row name="Slider">
        <div {...narrow}><Slider label="Volume" value={volume} onChange={setVolume} format={(v) => `${v} %`} /></div>
        <div {...narrow}><Slider label="Text size" value={size} min={1} max={7} marks={[1, 2, 3, 4, 5, 6, 7]} onChange={setSize} format={(v) => `Step ${v}`} /></div>
        <div {...narrow}><Slider label="Locked" value={70} onChange={() => undefined} disabled /></div>
      </Row>
    </>
  );
}

const LANGUAGES = ["Arabic", "Danish", "Dutch", "English", "Finnish", "French", "German", "Greek", "Italian", "Japanese", "Korean", "Polish", "Portuguese", "Spanish", "Swedish", "Turkish"].map((label) => ({ value: label.toLowerCase(), label }));
const RUNTIMES = [
  { value: "26.2", label: "iOS 26.2", group: "Installed", hint: "Newest" },
  { value: "26.0", label: "iOS 26.0", group: "Installed" },
  { value: "18.6", label: "iOS 18.6", group: "Older", disabled: true, hint: "Not downloaded" },
] as const;

function Fields() {
  const [name, setName] = useState("Weather");
  const [email, setEmail] = useState("mira@");
  const [notes, setNotes] = useState("");
  const [width, setWidth] = useState<number | null>(120);
  const [none, setNone] = useState<number | null>(null);
  const [opacity, setOpacity] = useState<number | null>(0.8);
  const [language, setLanguage] = useState<string>("italian");
  const [runtime, setRuntime] = useState<(typeof RUNTIMES)[number]["value"] | null>(null);
  return (
    <div {...style({ display: "grid", gap: 20, columns: { default: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, alignItems: "start" })}>
      <Field label="Project name" value={name} onChange={setName} hint="Shown under the icon." />
      <Field label="Email" type="email" value={email} onChange={setEmail} error={/@.+\../.test(email) ? null : "Add the part after the @, such as example.com."} />
      <Field label="Bundle identifier" value="com.example.weather" onChange={() => undefined} disabled />
      <Field label="Search" value={notes} onChange={setNotes} placeholder="Files, symbols, commands" />
      <Field label="Notes" multiline value={notes} onChange={setNotes} placeholder="What changed, and why" />
      <div {...style({ display: "grid", gap: 20 })}>
        <Field label="Language"><Select options={LANGUAGES} value={language} onChange={setLanguage} /></Field>
        <Field label="Runtime" error={runtime ? null : "Choose the version to run."}><Select options={RUNTIMES} value={runtime} onChange={setRuntime} placeholder="Choose a version" /></Field>
      </div>
      <Field label="Width"><NumberField mark="W" unit="pt" value={width} onChange={setWidth} min={0} max={500} /></Field>
      <Field label="Opacity" hint="Drag the mark, use the arrow keys, or type 1/3."><NumberField value={opacity} onChange={setOpacity} min={0} max={1} step={0.05} /></Field>
      <Field label="Spacing"><NumberField mark="S" unit="pt" value={none} onChange={setNone} empty="Auto" /></Field>
      <Field label="Locked"><NumberField mark="H" unit="pt" value={44} onChange={() => undefined} disabled /></Field>
      <Field label="Small list"><Select size="sm" options={LANGUAGES.slice(0, 4)} value="danish" onChange={() => undefined} /></Field>
      <Field label="Locked list"><Select options={LANGUAGES} value="danish" onChange={() => undefined} disabled /></Field>
    </div>
  );
}

function Overlays() {
  const [grid, setGrid] = useState(true);
  const [view, setView] = useState("tree");
  const [dialog, setDialog] = useState<"plain" | "long" | "ask" | null>(null);
  const [inner, setInner] = useState(false);
  const [sheet, setSheet] = useState<"bottom" | "stops" | "end" | null>(null);
  const [name, setName] = useState("Weather");
  const items: MenuItem[] = [
    { label: "Rename", shortcut: "Enter", onSelect: () => toast("Renamed") },
    { label: "Duplicate", shortcut: "Mod D", onSelect: () => toast("Duplicated") },
    { label: "Share", items: [{ label: "Copy link", onSelect: () => toast("Link copied", { kind: "success" }) }, { label: "Send to a person", items: [{ label: "Mira" }, { label: "Jonas" }] }, { label: "Export", disabled: true }] },
    { type: "separator" },
    { type: "heading", label: "View" },
    { label: "Show grid", checked: grid, keepOpen: true, onSelect: () => setGrid(!grid) },
    { label: "Tree", radio: true, checked: view === "tree", onSelect: () => setView("tree") },
    { label: "Outline", radio: true, checked: view === "outline", onSelect: () => setView("outline") },
    { type: "separator" },
    { label: "Delete", danger: true, hint: "Cannot be undone", onSelect: () => toast("Deleted", { kind: "warning", action: { label: "Undo", run: () => toast("Restored") } }) },
    { label: "Locked", disabled: true },
  ];
  return (
    <>
      <Row name="Menu">
        <Menu items={items} trigger={(p) => <Button {...p} iconEnd={<UpDownIcon />}>Actions</Button>} />
        <ContextMenu label="Canvas" items={items}>
          {(p) => <div tabIndex={0} {...p} {...style({ display: "grid", placeItems: "center", px: 24, h: 64, border: "1px dashed $line-control", r: "sm", color: "ink-secondary", outline: { focus: "2px focus" } })}>Right click or press long here</div>}
        </ContextMenu>
      </Row>
      <Row name="Popover, tooltip">
        <Popover label="Size" trigger={(p) => <Button {...p}>Change size</Button>}>
          {(close) => (
            <form {...style({ display: "grid", gap: 12 })} onSubmit={(e) => { e.preventDefault(); close(); }}>
              <Field label="Name" value={name} onChange={setName} />
              <Field label="Language"><Select options={LANGUAGES} value="italian" onChange={() => undefined} /></Field>
              <Button type="submit" variant="primary">Apply</Button>
            </form>
          )}
        </Popover>
        <Tooltip text="Runs the app again from the start" shortcut="Mod R">{(p) => <Button {...p}>Rerun</Button>}</Tooltip>
      </Row>
      <Row name="Dialog">
        <Button onClick={() => setDialog("plain")}>Open dialog</Button>
        <Button onClick={() => setDialog("long")}>Long dialog</Button>
        <Button onClick={() => setDialog("ask")}>One that asks</Button>
      </Row>
      <Row name="Sheet">
        <Button onClick={() => setSheet("bottom")}>From below</Button>
        <Button onClick={() => setSheet("stops")}>With two heights</Button>
        <Button onClick={() => setSheet("end")}>From the side</Button>
      </Row>
      <Row name="Toast">
        <Button onClick={() => toast("Screenshot saved")}>Plain</Button>
        <Button onClick={() => toast("Build finished", { kind: "success", detail: "14 files in 2.1 s" })}>Success</Button>
        <Button onClick={() => toast("Project closed", { action: { label: "Undo", run: () => toast("Opened again") } })}>With an action</Button>
        <Button onClick={() => toast("Could not connect", { kind: "error", detail: "The device stopped answering. Check the cable and try again." })}>Error</Button>
      </Row>
      <Dialog open={dialog === "plain"} onClose={() => setDialog(null)} title="Rename project" description="The new name appears under the icon at once." footer={<><Button onClick={() => setDialog(null)}>Cancel</Button><Button variant="primary" onClick={() => setDialog(null)}>Rename</Button></>}>
        <Field label="Name" value={name} onChange={setName} />
        <Field label="Language"><Select options={LANGUAGES} value="italian" onChange={() => undefined} /></Field>
        <div><Button size="sm" onClick={() => setInner(true)}>Open another one</Button></div>
        <Dialog open={inner} onClose={() => setInner(false)} title="On top" width={320}>Escape closes this one first.</Dialog>
      </Dialog>
      <Dialog open={dialog === "long"} onClose={() => setDialog(null)} title="What changed" footer={<Button variant="primary" onClick={() => setDialog(null)}>Close</Button>}>
        {Array.from({ length: 30 }, (_, i) => <p key={i} {...style({ m: 0 })}>Version {30 - i}. Scrolling keeps its speed when a list grows, and the keyboard no longer covers the field.</p>)}
      </Dialog>
      <Dialog open={dialog === "ask"} dismissable={false} onClose={() => setDialog(null)} title="Delete the project?" description="This removes 14 files. You cannot get them back." width={400} footer={<><Button onClick={() => setDialog(null)}>Keep it</Button><Button variant="danger" onClick={() => setDialog(null)}>Delete project</Button></>} />
      <Sheet open={sheet === "bottom"} onClose={() => setSheet(null)} title="Add to project" footer={<Button variant="primary" onClick={() => setSheet(null)}>Add</Button>}>
        <p {...style({ m: 0 })}>Pull it down, press Escape, or press beside it.</p>
      </Sheet>
      <Sheet open={sheet === "stops"} onClose={() => setSheet(null)} title="Layers" stops={[0.45, 1]}>
        {Array.from({ length: 40 }, (_, i) => <p key={i} {...style({ m: 0, py: 8, borderB: "line" })}>Layer {i + 1}</p>)}
      </Sheet>
      <Sheet open={sheet === "end"} side="end" onClose={() => setSheet(null)} title="Inspector" description="Swipe it away to the side."><Field label="Name" value={name} onChange={setName} /></Sheet>
    </>
  );
}

const WORDS = ["Button", "Label", "Stack", "Image", "Grid", "Toggle", "Chart", "Map", "Form", "Alert"];
const TEN_THOUSAND = Array.from({ length: 10_000 }, (_, i) => ({ id: `r${i}`, label: `${WORDS[i % WORDS.length]!} ${i + 1}` }));
const FRUIT = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry", "Fig", "Grape", "Lemon", "Mango", "Orange", "Peach", "Pear"].map((label) => ({ id: label, label }));
const FILES: readonly TreeNode[] = [
  { id: "src", label: "src", children: [
    { id: "app", label: "App.swift" },
    { id: "views", label: "Views", children: [{ id: "home", label: "HomeView.swift" }, { id: "detail", label: "DetailView.swift" }, { id: "row", label: "ForecastRow.swift" }] },
    { id: "models", label: "Models", children: [{ id: "weather", label: "Weather.swift" }] },
  ] },
  { id: "assets", label: "Assets", children: [{ id: "icon", label: "AppIcon.png" }] },
  { id: "readme", label: "README.md" },
];
const frame = style({ border: "line", r: "sm", bg: "base" });

function Lists() {
  const [fruit, setFruit] = useState<string | null>("Cherry");
  const [row, setRow] = useState<string | null>("r4");
  const [file, setFile] = useState<string | null>("home");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(["src", "views"]));
  const items = useMemo(() => TEN_THOUSAND, []);
  return (
    <div {...style({ display: "grid", gap: 20, columns: { default: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" } })}>
      <Row name="List" wide><List {...style(frame, { h: 220 })} label="Fruit" items={FRUIT} itemKey={(f) => f.id} itemLabel={(f) => f.label} isDisabled={(f) => f.id === "Fig"} selected={fruit} onSelect={(f) => setFruit(f.id)} /></Row>
      <Row name="Tree" wide><Tree {...style(frame, { h: 220 })} label="Files" nodes={FILES} expanded={open} onExpandedChange={setOpen} selected={file} onSelect={(n) => setFile(n.id)} /></Row>
      <Row name="10,000 rows" wide><List {...style(frame, { h: 220 })} label="Views" items={items} itemKey={(f) => f.id} itemLabel={(f) => f.label} selected={row} onSelect={(f) => setRow(f.id)} render={(f, s) => <><StatusDot status={s.selected ? "running" : "passed"} /><span {...style({ truncate: true })}>{f.label}</span></>} /></Row>
      <Row name="Uneven rows" wide><VirtualList {...style(frame, { h: 220 })} label="Log" count={10_000} rowHeight={uneven} render={(i) => <div {...style({ px: 12, py: 4, borderB: "line", h: "100%", boxSizing: "border-box", overflow: "hidden" })}>Line {i + 1}{i % 3 === 0 && <div {...style({ color: "ink-tertiary" })}>with a second line</div>}</div>} /></Row>
      <Row name="Empty list" wide><List {...style(frame, { h: 160 })} label="Results" items={[]} itemKey={String} itemLabel={String} selected={null} onSelect={() => undefined} empty={<EmptyState title="No results" />} /></Row>
      <Row name="Splitter" wide><Panes /></Row>
    </div>
  );
}
const uneven = (i: number) => (i % 3 === 0 ? 49 : 29);

function Panes() {
  const [size, setSize] = useState(140);
  const [below, setBelow] = useState(60);
  const pane = style({ display: "grid", placeItems: "center", grow: 1, color: "ink-secondary" });
  return (
    <div {...style(frame, { h: 160, overflow: "hidden" })}>
      <Splitter label="Width of the files" size={size} defaultSize={140} min={80} max={320} rest={100} onChange={setSize}>
        <div {...pane}>{size} px</div>
        <Splitter label="Height of the log" direction="column" fixed="end" size={below} defaultSize={60} min={32} max={120} rest={40} onChange={setBelow}>
          <div {...pane}>Rest</div>
          <div {...pane}>{below} px</div>
        </Splitter>
      </Splitter>
    </div>
  );
}

const STATES: readonly Status[] = ["passed", "failed", "warning", "skipped", "running", "unknown"];
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#8fb8a8"/><circle cx="20" cy="16" r="7" fill="#26443c"/><path d="M6 40a14 14 0 0 1 28 0" fill="#26443c"/></svg>')}`;

const Small = () => (
  <>
    <Row name="Status">{STATES.map((s) => <StatusDot key={s} status={s} showLabel />)}</Row>
    <Row name="Avatar">
      <Avatar name="Mira Okafor" size={20} /><Avatar name="Mira Okafor" /><Avatar name="Mira Okafor" size={32} present /><Avatar name="Mira Okafor" size={40} src={PICTURE} present />
      <Avatar name="Helium" kind="agent" size={32} /><Avatar name="Neon" kind="agent" size={32} present /><Avatar name="Broken picture" size={32} src="data:image/png;base64,AAAA" /><Avatar name="李 小龙" size={32} />
    </Row>
    <Row name="Keys"><Kbd keys="Mod K" /><Kbd keys="Mod Shift P" /><Kbd keys="Mod J, then A" /><Kbd keys="Escape" /><Kbd keys="ArrowUp" /><Kbd keys="Mod D" plain /></Row>
    <Row name="Nothing yet" wide>
      <EmptyState {...style(frame)} title="No devices" icon={<InfoIcon size={24} />} action={<Button size="sm">Add a device</Button>}>Connect one with a cable, or start one here.</EmptyState>
    </Row>
  </>
);

export const SECTIONS: readonly { readonly id: string; readonly title: string; readonly Show: ComponentType }[] = [
  { id: "buttons", title: "Buttons", Show: Buttons },
  { id: "choices", title: "Choices", Show: Choices },
  { id: "fields", title: "Fields", Show: Fields },
  { id: "overlays", title: "Overlays", Show: Overlays },
  { id: "lists", title: "Lists and panes", Show: Lists },
  { id: "small", title: "Small parts", Show: Small },
];
