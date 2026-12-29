import { useRef, useState } from "react";
import { Button, Dialog, Menu, Popover, Sheet, style, Tabs } from "cordwain";
import { Glide, Presence, Spring, type Moving } from "cordwain/motion";
import { log } from "./log";

declare global {
  interface Window {
    /** The two kinds of spring, each with a box it moves. */
    movers: { readonly glide: Moving; readonly spring: Moving };
  }
}

function Movers() {
  const one = useRef<HTMLDivElement>(null);
  const two = useRef<HTMLDivElement>(null);
  useState(() => {
    window.movers = {
      glide: new Glide(() => [{ element: one.current, at: (x) => ({ transform: `translateX(${x}px)` }) }]),
      spring: new Spring(0, (x) => { if (two.current) two.current.style.transform = `translateX(${x}px)`; }),
    };
  });
  return (
    <div>
      <div ref={one} data-box="glide" {...style({ w: 40, h: 40, bg: "accent" })} />
      <div ref={two} data-box="spring" {...style({ w: 40, h: 40, bg: "ink" })} />
    </div>
  );
}

function Leaving() {
  const [present, setPresent] = useState(false);
  return (
    <>
      <Button onClick={() => setPresent((p) => !p)}>Turn</Button>
      <Presence present={present} onExitComplete={() => log("gone")}>
        <p {...style({ opacity: { default: 0, open: { default: 1, enter: 0 } }, transition: "opacity", duration: "300ms", ease: "linear" })}>Note</p>
      </Presence>
    </>
  );
}

function Everything() {
  const [open, setOpen] = useState("");
  const [tab, setTab] = useState("one");
  return (
    <>
      <Button onClick={() => setOpen("sheet")}>Sheet</Button> <Button onClick={() => setOpen("dialog")}>Dialog</Button>
      <Menu trigger={(p) => <Button {...p}>Menu</Button>} items={[{ label: "First", onSelect: () => log("first") }]} />
      <Popover label="More" trigger={(p) => <Button {...p}>Popover</Button>}><p>Inside</p></Popover>
      <Tabs label="Pages" value={tab} onChange={setTab} tabs={[{ value: "one", label: "One", content: "First page" }, { value: "two", label: "Two", content: "Second page" }]} />
      <Sheet open={open === "sheet"} onClose={() => setOpen("")} title="From below"><div {...style({ h: 400 })} /></Sheet>
      <Dialog open={open === "dialog"} onClose={() => setOpen("")} title="In the middle"><p>Words</p></Dialog>
    </>
  );
}

export const MOTION = { movers: Movers, leaving: Leaving, moving: Everything };
