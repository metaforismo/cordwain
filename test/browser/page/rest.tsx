import { useState, type ComponentType } from "react";
import { Accordion, Badge, Button, Carousel, Collapsible, Image, Markdown, Meter, Progress, ScrollArea, Skeleton, Spinner, style } from "cordwain";
import { log } from "./log";

const column = style({ display: "grid", gap: 14, w: 480 });
const ITEMS = [
  { id: "a", title: "First", content: <>Alpha <Button>Inside</Button></> },
  { id: "b", title: "Second", content: "Beta" },
  { id: "c", title: "Shut", content: "Gamma", disabled: true },
  { id: "d", title: "Fourth", content: "Delta" },
];
const Fold = () => (
  <div {...column}>
    <Accordion items={ITEMS} one onOpenChange={(open) => log("open", open.join("+"))} />
    <Collapsible label="More" onOpenChange={(o) => log("more", o)}>Epsilon <Button>Deep</Button></Collapsible>
    <Button>After</Button>
  </div>
);
const Slides = () => (
  <div {...column}>
    <Carousel label="Pairs" slide={300} gap={10}>{["One", "Two", "Three", "Four", "Five"].map((n) => <div key={n} {...style({ h: 120, bg: "control", display: "grid", placeItems: "center" })}><Button onClick={() => log("press", n)}>{n}</Button></div>)}</Carousel>
    <Carousel label="Alone"><p>Only one</p></Carousel>
  </div>
);
const TEXT = "# Head\n\nSome **bold** [link](https://x.example/a) [bad](javascript:alert(1)) <b>tag</b> ![pic](https://x.example/p.png)\n\n- [x] done\n- [ ] open\n\n```js\nlet a = 1;\n```\n";
function Written() {
  const [n, setN] = useState(20);
  return <div {...column}><Markdown streaming={n < TEXT.length}>{TEXT.slice(0, n)}</Markdown><Button onClick={() => setN(Math.min(TEXT.length, n + 40))}>Go on</Button></div>;
}
function Said() {
  const [src, setSrc] = useState("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7");
  return (
    <div {...column}>
      <Progress label="Cutting" value={3} max={8} />
      <Progress label="Waiting" />
      <Meter label="Hides" value={12} max={40} detail="12 of 40 hides" />
      <Spinner label="Loading the orders" />
      <Skeleton lines={3} />
      <Badge count={128} countOf="unread" /><Badge count={0} />
      <Image src={src} alt="A shoe" ratio={2} {...style({ w: 200 })} />
      <Button onClick={() => setSrc("data:image/png;base64,broken")}>Break</Button>
      <ScrollArea label="Rules" {...style({ h: 80 })}><p {...style({ m: 0 })}>{"One rule after the other. ".repeat(60)}</p></ScrollArea>
      <ScrollArea label="Short" {...style({ h: 80 })}><p {...style({ m: 0 })}>One</p></ScrollArea>
    </div>
  );
}
export const REST: Readonly<Record<string, ComponentType>> = { fold: Fold, slides: Slides, markdown: Written, said: Said };
