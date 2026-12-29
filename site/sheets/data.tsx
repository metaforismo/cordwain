import { useState } from "react";
import { Avatar, DataTable, FileIcon, FolderIcon, IconButton, MoreIcon, SearchField, StatusDot, style, Table, Tree, VirtualList, type Column, type TreeNode } from "cordwain";
import { Line, Part, Sheet } from "./parts";

const PEOPLE = ["Ines Moreau", "Ferenc Szabó", "Aiko Tanaka", "Tomás Rivera", "Leïla Haddad", "Jonas Berg", "Maud O’Rourke", "Wei Zhang"];
const MODELS = ["Derby", "Oxford", "Loafer", "Chelsea boot", "Monk", "Riding boot"];
const LEATHERS = ["Shell cordovan", "Box calf", "Suede", "Scotch grain"];
const STAGES = ["Measured", "Last carved", "Clicked", "Closed", "Lasted", "Finished"];
export interface Order { readonly id: string; readonly who: string; readonly model: string; readonly leather: string; readonly stage: number; readonly due: Date; readonly price: number; readonly paid: boolean }
export const makeOrders = (count: number): readonly Order[] => Array.from({ length: count }, (_, i) => {
  const r = (n: number) => ((i * 7919 + n * 104729) % 9973) / 9973;
  return { id: String(2291 + i), who: PEOPLE[Math.floor(r(1) * 8)]!, model: MODELS[Math.floor(r(2) * 6)]!, leather: LEATHERS[Math.floor(r(3) * 4)]!, stage: Math.floor(r(4) * 6), due: new Date(2026, 5, 1 + Math.floor(r(5) * 200)), price: 680 + Math.floor(r(6) * 140) * 10, paid: r(7) > 0.4 };
});
const ORDERS = makeOrders(10_000);
const nothing = () => undefined;
const COLUMNS: readonly Column<Order>[] = [
  { id: "who", header: "Customer", value: (o) => o.who, width: 200, pinned: "start", filter: "text", cell: (o) => <span {...style({ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 560 })}><Avatar name={o.who} size={24} />{o.who}</span> },
  { id: "id", header: "Order", value: (o) => o.id, width: 90 },
  { id: "model", header: "Model", value: (o) => o.model, filter: "choice" },
  { id: "leather", header: "Leather", value: (o) => o.leather, filter: "choice" },
  { id: "stage", header: "Stage", value: (o) => o.stage, end: false, width: 130, cell: (o) => <StatusDot status={o.stage === 5 ? "passed" : o.stage === 0 ? "unknown" : "running"} label={STAGES[o.stage]!} showLabel /> },
  { id: "due", header: "Due", value: (o) => o.due, width: 130 },
  { id: "price", header: "Price", value: (o) => o.price, width: 100, cell: (o) => `€ ${o.price.toLocaleString("en")}` },
  { id: "more", header: "", value: () => null, sortable: false, width: 52, pinned: "end", cell: (o) => <IconButton size="sm" label={`More for order ${o.id}`} tooltip={false} tabIndex={-1}><MoreIcon /></IconButton> },
];
const FACTS = [{ id: "a", what: "Upper, shell cordovan, two feet", hours: 6, cost: 412 }, { id: "b", what: "Sole, oak bark tanned", hours: 4.5, cost: 96 }, { id: "c", what: "Last, carved and kept for ten years, with the notes on the left instep and everything else that was said about it", hours: 11, cost: 340 }];
const NODES: readonly TreeNode[] = [
  { id: "p", label: "Patterns", children: [{ id: "d", label: "Derby", children: [{ id: "d1", label: "Vamp.svg" }, { id: "d2", label: "Quarter, left and right.svg" }, { id: "d3", label: "Tongue.svg" }] }, { id: "o", label: "Oxford", children: [{ id: "o1", label: "Cap.svg" }] }] },
  { id: "l", label: "Lasts", children: [{ id: "l1", label: "Moreau, 39 E.stl" }] }, { id: "n", label: "Notes.md" },
];

export function Data() {
  const [query, setQuery] = useState("");
  const [some, setSome] = useState<ReadonlySet<string>>(new Set(["2293", "2295"]));
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(["p", "d"]));
  const [node, setNode] = useState<string | null>("d2");
  return (
    <Sheet>
      <Part name="Orders">
        <Line><SearchField label="Find an order" hideLabel value={query} onChange={setQuery} placeholder="Name, model or leather" {...style({ w: 280 })} /><span {...style({ color: "ink-tertiary" })}>{some.size} of 10,000 chosen</span></Line>
        <DataTable label="Orders" columns={COLUMNS} rows={ORDERS} rowKey={(o) => o.id} rowLabel={(o) => `order ${o.id}`} query={query} selected={some} onSelectedChange={setSome} onOpen={nothing} {...style({ h: 420 })} />
        <DataTable label="No orders" columns={COLUMNS.slice(0, 5)} rows={[]} rowKey={(o) => o.id} {...style({ h: 160 })} />
      </Part>
      <Part name="Facts">
        <Table label="What goes into a pair" columns={[{ id: "what", header: "Work", value: (f) => f.what }, { id: "hours", header: "Hours", value: (f) => f.hours, width: 90 }, { id: "cost", header: "Cost", value: (f) => f.cost, width: 110, cell: (f) => `€ ${f.cost}` }]} rows={FACTS} rowKey={(f) => f.id} sums={{ hours: "21.5", cost: "€ 848" }} />
      </Part>
      <Part name="Files">
        <div {...style({ display: "grid", columns: { default: 1, md: 2 }, gap: 20 })}>
          <Tree label="Files" nodes={NODES} expanded={open} onExpandedChange={setOpen} selected={node} onSelect={(n) => setNode(n.id)} render={(n) => <span {...style({ display: "inline-flex", alignItems: "center", gap: 7, minW: 0 })}>{n.children ? <FolderIcon /> : <FileIcon />}<span {...style({ truncate: true })}>{n.label}</span></span>} {...style({ h: 260, border: "edge line", r: "lg", bg: "raised" })} />
          <VirtualList label="Every stitch" count={100_000} rowHeight={(i) => (i % 5 === 0 ? 46 : 30)} render={(i) => <div {...style({ px: 14, h: "100%", display: "flex", alignItems: "center", borderB: "line", justifyContent: "space-between" })}><span>Stitch {(i + 1).toLocaleString("en")}</span>{i % 5 === 0 && <span {...style({ color: "ink-tertiary", text: "caption" })}>new thread</span>}</div>} {...style({ h: 260, border: "edge line", r: "lg", bg: "raised" })} />
        </div>
      </Part>
    </Sheet>
  );
}
