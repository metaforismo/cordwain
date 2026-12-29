import { useState } from "react";
import {
  AlertDialog, Avatar, BellIcon, Breadcrumbs, Button, ButtonGroup, CalendarIcon, CommandPalette, DownIcon, FilterIcon, HomeIcon, HoverCard, IconButton, Link, Menu, Menubar, NavigationMenu, Pagination, PersonIcon, PinIcon, PlusIcon, Popover, SearchIcon, Select, Separator, SettingsIcon,
  Sheet as SidePanel, Stepper, style, TextField, toast, Toaster, Toggle, Toolbar, type NavigationItem,
} from "cordwain";
import { Line, Part, Sheet } from "./parts";

const nothing = () => undefined;
const LONG = "A name that is far too long for the place it is in, because somebody wrote a whole sentence";
const STEPS = [{ label: "Measure", hint: "12 May" }, { label: "Last", hint: "26 May" }, { label: "First fitting", hint: "Tomorrow, 10:30" }, { label: "Welt and sole" }, { label: "Collect" }];
const PAGES: readonly NavigationItem[] = [
  { label: "Today", href: "#today", current: true },
  { label: "Leathers", items: [{ label: "Shell cordovan", href: "#a", hint: "Glazed by hand, six months in the pits" }, { label: "Box calf", href: "#b", hint: "Fine and close, for town" }, { label: "Scotch grain", href: "#c", hint: "Pressed, for wet ground" }, { label: "Suede", href: "#d", hint: "The flesh side, brushed" }] },
  { label: "Prices", href: "#prices" }, { label: "The workshop", href: "#shop" },
];
const SIDE: readonly NavigationItem[] = [
  { label: "Today", href: "#", icon: <HomeIcon /> }, { label: "Orders", href: "#", icon: <CalendarIcon />, badge: 14 }, { label: "People", icon: <PersonIcon />, items: [{ label: "Customers", href: "#" }, { label: "Makers", href: "#", current: true }] }, { label: "Settings", href: "#", icon: <SettingsIcon /> },
];

export function Navigation() {
  const [page, setPage] = useState(6);
  const [step, setStep] = useState(2);
  const [open, setOpen] = useState("");
  const [bold, setBold] = useState(true);
  const close = () => setOpen("");
  return (
    <Sheet>
      <Part name="Pages">
        <NavigationMenu label="Site" items={PAGES} />
        <div {...style({ display: "grid", columns: { default: 1, md: "220px 1fr" }, gap: 32, alignItems: "start" })}>
          <NavigationMenu label="App" side items={SIDE} />
          <div {...style({ display: "grid", gap: 22 })}>
            <Breadcrumbs items={[{ label: "Orders", href: "#" }, { label: "2026", href: "#" }, { label: "May", href: "#" }, { label: "Week 21", href: "#" }, { label: "Moreau", href: "#" }, { label: "Order 2291" }]} />
            <Breadcrumbs items={[{ label: "Orders", href: "#" }, { label: LONG, href: "#" }, { label: LONG }]} />
            <Pagination page={page} count={24} onChange={setPage} />
            <div {...style({ w: 220 })}><Pagination page={page} count={24} onChange={setPage} /></div>
            <p {...style({ m: 0, text: "reading", maxW: 520 })}>Your last stays with us for ten years. Read <Link href="#">how we keep them</Link>, or see the <Link href="https://example.com" external>rules of the guild</Link>. <Link quiet href="#">Back to the orders</Link></p>
          </div>
        </div>
      </Part>
      <Part name="Steps">
        <Stepper label="Your shoes" steps={STEPS} current={step} onChange={setStep} />
        <div {...style({ w: 260 })}><Stepper label="Your shoes, upright" upright steps={STEPS.map((s, i) => (i === 1 ? { ...s, wrong: true } : s))} current={step} /></div>
      </Part>
      <Part name="Tools">
        <Menubar label="Pattern" menus={[{ label: "File", items: [{ label: "New", shortcut: "Mod N" }, { label: "Open", shortcut: "Mod O" }] }, { label: "Edit", items: [{ label: "Undo", shortcut: "Mod Z" }] }, { label: "View", items: [{ label: "Grid", checked: true }] }, { label: "Help", items: [], disabled: true }]} />
        <Toolbar label="Pattern tools">
          <IconButton label="Add a piece"><PlusIcon /></IconButton><IconButton label="Filter"><FilterIcon /></IconButton><Separator upright />
          <Toggle label="Pin" pressed={bold} onChange={setBold} icon={<PinIcon />} /><Separator upright /><Select label="Size" size="sm" options={[{ value: "41", label: "Size 41" }]} value="41" onChange={nothing} {...style({ w: 110 })} /><Button variant="quiet">Check the pattern</Button>
        </Toolbar>
        <Line>
          <ButtonGroup label="Send"><Button>Send the pattern</Button><Menu items={[{ label: "Send tomorrow" }, { label: "Only save" }]} trigger={(p) => <IconButton {...p} label="Other ways" variant="secondary"><DownIcon /></IconButton>} /></ButtonGroup>
          <ButtonGroup label="Zoom"><Button>Out</Button><Button>100 %</Button><Button>In</Button></ButtonGroup>
          <Separator {...style({ w: 160 })}>or</Separator>
        </Line>
      </Part>
      <Part name="Overlays">
        <Line>
          <Button id="alert" variant="danger" onClick={() => setOpen("alert")}>Cancel order</Button><Button id="side" onClick={() => setOpen("side")}>Side panel</Button><Button id="up" onClick={() => setOpen("up")}>From below</Button><Button id="find" icon={<SearchIcon />} onClick={() => setOpen("find")}>Commands</Button>
          <Popover label="Remind me" trigger={(p) => <Button id="pop" icon={<BellIcon />} {...p}>Remind me</Button>}>{(done) => <div {...style({ display: "grid", gap: 14, w: 260 })}><TextField label="Days before" value="2" onChange={nothing} end="days" /><Button variant="primary" onClick={done}>Set the reminder</Button></div>}</Popover>
          <Button id="toast" onClick={() => { toast("Pattern sent", { kind: "success", detail: "Ferenc will open it tomorrow at nine." }); toast("The scan is too dark", { kind: "error", detail: "Take the picture near a window and add it again.", action: { label: "Add again", run: nothing } }); toast("Order 2291 moved to 3 June", { action: { label: "Undo", run: nothing } }); }}>Toasts</Button>
          <HoverCard trigger={(p) => <Link href="#" {...p}>Ferenc Szabó</Link>}><div {...style({ display: "flex", gap: 12 })}><Avatar name="Ferenc Szabó" size={40} present /><div><div {...style({ text: "strong" })}>Ferenc Szabó</div><div {...style({ color: "ink-secondary" })}>Cuts the leather. At his bench until four.</div></div></div></HoverCard>
        </Line>
        <AlertDialog open={open === "alert"} onClose={close} danger title="Cancel order 2291?" description="The leather is cut already, so € 340 of € 1,480 cannot be given back." confirm="Cancel order" cancel="Keep it" onConfirm={() => new Promise((_, fail) => setTimeout(() => fail(new Error("offline")), 400))} />
        <SidePanel open={open === "side"} onClose={close} side="end" title="Order 2291" description="Ines Moreau, Derby in shell cordovan" footer={<Button variant="primary" onClick={close}>Done</Button>}><Stepper label="Steps" upright steps={STEPS} current={2} /></SidePanel>
        <SidePanel open={open === "up"} onClose={close} title="Move the fitting" footer={<Button variant="primary" onClick={close}>Move it</Button>}><TextField label="Day" value="3 June" onChange={nothing} /></SidePanel>
        <CommandPalette open={open === "find"} onClose={close} commands={["New order", "Find a customer", "Open the leather store", "Print the cutting list", "Move the fitting", "Send the pattern"].map((label, i) => ({ id: label, label, group: i < 3 ? "Go to" : "Order 2291", run: nothing, ...(i === 0 && { shortcut: "Mod N" }) }))} />
        <Toaster />
      </Part>
    </Sheet>
  );
}
