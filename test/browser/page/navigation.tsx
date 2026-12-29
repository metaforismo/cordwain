import { useState, type ComponentType } from "react";
import {
  AlertDialog, Breadcrumbs, Button, ButtonGroup, CommandPalette, HoverCard, IconButton, Link, LinkProvider, Menu, Menubar, NavigationMenu, Pagination, PlusIcon, Popover, Separator, Stepper, style, TextField, Toaster, toast, Toolbar, type AnchorProps,
} from "cordwain";
import { log } from "./log";

const column = style({ display: "grid", gap: 14, w: 560 });

function Ask() {
  const [open, setOpen] = useState(false);
  const [tries, setTries] = useState(0);
  return (
    <div {...column}>
      <Popover label="More" trigger={(p) => <Button {...p}>More</Button>}>{() => <Button onClick={() => setOpen(true)}>Delete</Button>}</Popover>
      <AlertDialog
        open={open} onClose={() => { log("closed"); setOpen(false); }} danger title="Delete 3 orders?" description="They cannot be brought back." confirm="Delete them" cancel="Keep them"
        failed={() => "The server is away."}
        onConfirm={async () => {
          setTries(tries + 1);
          await new Promise((done) => setTimeout(done, 80));
          if (tries === 0) throw new Error("away");
          log("deleted");
        }}
      />
    </div>
  );
}

const Routed = ({ href, onClick, ...props }: AnchorProps) => (
  <a {...props} href={href} data-routed="" onClick={(e) => { onClick?.(e); if (e.defaultPrevented) return; e.preventDefault(); log("went", href); }} />
);
function Ways() {
  const [page, setPage] = useState(6);
  const [step, setStep] = useState(2);
  return (
    <LinkProvider component={Routed}>
      <div {...column}>
        <NavigationMenu label="Site" items={[{ label: "Today", href: "/today", current: true }, { label: "Leathers", items: [{ label: "Calf", href: "/calf" }, { label: "Suede", href: "/suede" }] }, { label: "Prices", href: "/prices" }]} />
        <Breadcrumbs items={["Orders", "2026", "May", "Week", "Moreau"].map((label) => ({ label, href: `/${label}` })).concat({ label: "Order", href: "" })} />
        <Pagination page={page} count={24} onChange={(n) => { log("page", n); setPage(n); }} hrefFor={(n) => `/page/${n}`} />
        <Stepper label="Your shoes" steps={[{ label: "Measure" }, { label: "Last", wrong: true }, { label: "Fitting" }, { label: "Collect" }]} current={step} onChange={(n) => { log("step", n); setStep(n); }} />
        <Link href="https://example.com" external>Guild</Link>
        <HoverCard trigger={(p) => <Link href="/ferenc" {...p}>Ferenc</Link>}><Button>Write</Button></HoverCard>
      </div>
    </LinkProvider>
  );
}

const item = (label: string) => ({ label, onSelect: () => log("chose", label) });
function Tools() {
  const [text, setText] = useState("ab");
  const [find, setFind] = useState(false);
  return (
    <div {...column}>
      <Menubar label="App" menus={[{ label: "File", items: [item("New"), item("Open")] }, { label: "Off", items: [], disabled: true }, { label: "Edit", items: [item("Undo"), { label: "Copy as", items: [item("Text"), item("Picture")] }] }]} />
      <Toolbar label="Tools">
        <IconButton label="Add"><PlusIcon /></IconButton><Button disabled>Never</Button><Separator upright /><TextField label="Name" value={text} onChange={setText} />
        <ButtonGroup label="Send"><Button>Send</Button><Menu items={[item("Tomorrow")]} trigger={(p) => <IconButton {...p} label="Other ways"><PlusIcon /></IconButton>} /></ButtonGroup>
      </Toolbar>
      <Button onClick={() => setFind(true)}>Find</Button>
      <Button onClick={() => toast("No line", { kind: "error", detail: "Try again.", action: { label: "Again", run: () => log("again") } })}>Fail</Button>
      <CommandPalette open={find} onClose={() => setFind(false)} commands={[{ id: "a", label: "New order", group: "Go to", run: () => log("run", "a") }, { id: "b", label: "Print", group: "Order", run: () => log("run", "b") }, { id: "c", label: "Customers", group: "Go to", run: () => log("run", "c") }]} />
      <Toaster />
    </div>
  );
}

export const NAVIGATION: Readonly<Record<string, ComponentType>> = { ask: Ask, ways: Ways, tools: Tools };
