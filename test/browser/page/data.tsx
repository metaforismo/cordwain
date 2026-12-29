import { useState, type ComponentType } from "react";
import { Button, DataTable, style, Table, VirtualList, type Column } from "cordwain";
import { log } from "./log";

interface Pair { readonly id: string; readonly name: string; readonly size: number | null; readonly kind: string; readonly made: Date }
const make = (count: number): readonly Pair[] => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Pair ${(i * 7) % count}`, size: i % 10 === 3 ? null : 36 + ((i * 5) % 11), kind: ["Derby", "Oxford", "Élan"][i % 3]!, made: new Date(2026, 0, 1 + (i % 300)) }));
const COLUMNS: readonly Column<Pair>[] = [
  { id: "name", header: "Name", value: (p) => p.name, width: 140, pinned: "start", filter: "text" },
  { id: "size", header: "Size", value: (p) => p.size, width: 120, end: true },
  { id: "kind", header: "Kind", value: (p) => p.kind, width: 200, filter: "choice" },
  { id: "made", header: "Made", value: (p) => p.made, width: 200, cell: (p) => p.made.toISOString().slice(0, 10) },
  { id: "act", header: "Do", value: () => null, sortable: false, width: 160, cell: (p) => <Button size="sm" tabIndex={-1} onClick={() => log("send", p.id)}>Send</Button> },
];
const FEW = make(12);
let many: readonly Pair[] | null = null;

function Rows({ rows }: { readonly rows: readonly Pair[] }) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  return (
    <div {...style({ display: "grid", gap: 10, w: 560 })}>
      <input aria-label="Look" value={query} onChange={(e) => setQuery(e.target.value)} />
      <DataTable label="Pairs" columns={COLUMNS} rows={rows} rowKey={keyOf} query={query} selected={chosen} onSelectedChange={(s) => { log("chosen", [...s].slice(0, 5).join("+"), s.size); setChosen(s); }} onOpen={(p) => log("open", p.id)} {...style({ h: 300 })} />
      <Button>After</Button>
    </div>
  );
}
const keyOf = (p: Pair) => p.id;
const Few = () => <Rows rows={FEW} />;
const Many = () => <Rows rows={(many ??= make(100_000))} />;
const Long = () => <VirtualList label="Long" count={100_000} rowHeight={(i) => (i % 2 ? 20 : 40)} render={(i) => `Row ${i}`} {...style({ h: 200, w: 300 })} />;
const Facts = () => <Table label="Facts" columns={COLUMNS.slice(0, 3)} rows={FEW.slice(0, 2)} rowKey={keyOf} sums={{ size: "77" }} />;

export const DATA: Readonly<Record<string, ComponentType>> = { few: Few, many: Many, long: Long, facts: Facts };
