import { useMemo, useState } from "react";
import { Badge, Button, DataTable, Menu, Meter, MoreIcon, IconButton, SearchField, Segmented, StatusDot, style, Theme, toast, type Column } from "cordwain";

/** Kilometres from Vienna, and minutes from 19:00. */
const STATIONS = [["Vienna", 0], ["Leoben", 178], ["Klagenfurt", 316], ["Villach", 354], ["Udine", 470], ["Bologna", 750], ["Florence", 847]] as const;
const [START, END, NOW] = [0, 720, 342];
interface Train {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly late: number;
  readonly near: string;
  readonly taken: number;
  readonly berths: number;
  readonly path: readonly (readonly [minute: number, km: number])[];
}
const TRAINS: readonly Train[] = [
  { id: "NJ 40", from: "Vienna", to: "Florence", late: 0, near: "Udine", taken: 118, berths: 124, path: [[23, 0], [134, 178], [242, 316], [281, 354], [305, 354], [400, 470], [592, 750], [678, 847]] },
  { id: "NJ 41", from: "Florence", to: "Vienna", late: 14, near: "Udine", taken: 97, berths: 124, path: [[70, 847], [160, 750], [352, 470], [452, 354], [478, 354], [512, 316], [612, 178], [710, 0]] },
  { id: "EN 236", from: "Vienna", to: "Bologna", late: 0, near: "Villach", taken: 61, berths: 80, path: [[95, 0], [205, 178], [300, 316], [330, 354], [360, 354], [470, 470], [690, 750]] },
  { id: "NJ 466", from: "Villach", to: "Vienna", late: 38, near: "Leoben", taken: 74, berths: 90, path: [[170, 354], [205, 316], [345, 178], [470, 0]] },
  { id: "D 733", from: "Udine", to: "Vienna", late: 0, near: "Klagenfurt", taken: 33, berths: 60, path: [[180, 470], [290, 354], [320, 316], [450, 178], [570, 0]] },
  { id: "EN 294", from: "Bologna", to: "Udine", late: 6, near: "Bologna", taken: 52, berths: 60, path: [[330, 750], [520, 470]] },
  { id: "NJ 235", from: "Leoben", to: "Florence", late: 0, near: "Klagenfurt", taken: 80, berths: 90, path: [[230, 178], [335, 316], [372, 354], [480, 470], [640, 750], [715, 847]] },
];
const clock = (m: number) => `${String((19 + Math.floor(m / 60)) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
const [WIDE, HIGH, LEFT, TOP] = [1000, 270, 104, 14];
// On a phone the drawing is smaller than its own size, so its letters are larger in it.
const letters = style({ fontSize: { default: 17, md: 11.5 } });
const x = (minute: number) => LEFT + ((minute - START) / (END - START)) * (WIDE - LEFT - 14);
const y = (km: number) => TOP + (km / 847) * (HIGH - TOP - 34);

/** The way up to now, and the way that is still to come. */
function split(path: Train["path"]): readonly [string, string, readonly [number, number] | null] {
  const line = (points: readonly (readonly [number, number])[]) => points.map(([m, km], i) => `${i ? "L" : "M"}${x(m).toFixed(1)} ${y(km).toFixed(1)}`).join("");
  const after = path.findIndex(([m]) => m > NOW);
  if (after < 0) return [line(path), "", null];
  if (after === 0) return ["", line(path), null];
  const [[m0, k0], [m1, k1]] = [path[after - 1]!, path[after]!];
  const here = [NOW, k0 + ((k1 - k0) * (NOW - m0)) / (m1 - m0)] as const;
  return [line([...path.slice(0, after), here]), line([here, ...path.slice(after)]), here];
}

/** Every train as a line through the night: across is time, down is the way south. Where two lines cross, two trains meet. */
function Night({ chosen }: { readonly chosen: string }) {
  const lines = useMemo(() => TRAINS.map((t) => ({ ...t, way: split(t.path) })), []);
  return (
    <svg viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label={`All trains between Vienna and Florence from 19:00 to 7:00. ${chosen} is marked. The table below has the same trains.`} {...style({ display: "block", w: "100%", minW: 640 })}>
      {STATIONS.map(([name, km]) => (
        <g key={name}>
          <line x1={LEFT} x2={WIDE - 14} y1={y(km)} y2={y(km)} stroke="var(--ui-line)" />
          <text x={LEFT - 10} y={y(km) + (name === "Klagenfurt" ? 1 : name === "Villach" ? 9 : 4)} textAnchor="end" {...letters} fill="var(--ui-ink-secondary)">{name}</text>
        </g>
      ))}
      {[60, 180, 300, 420, 540, 660].map((m) => <text key={m} x={x(m)} y={HIGH - 4} textAnchor="middle" {...letters} fill="var(--ui-ink-tertiary)">{clock(m)}</text>)}
      {[...lines].sort((a, b) => Number(a.id === chosen) - Number(b.id === chosen)).map(({ id, late, way: [done, next, here] }) => {
        const own = id === chosen;
        const colour = own ? "var(--ui-thread)" : late ? "var(--ui-warning)" : "var(--ui-ink-tertiary)";
        return (
          <g key={id} fill="none" stroke={colour} strokeWidth={own ? 3 : 1.5} strokeLinejoin="round" strokeLinecap="round">
            <path d={done} />
            <path d={next} strokeDasharray={own ? ".1 7" : ".1 5"} opacity={own ? 1 : 0.8} />
            {here && <circle cx={x(here[0])} cy={y(here[1])} r={own ? 5 : 3} fill={colour} stroke="none" />}
          </g>
        );
      })}
      <line x1={x(NOW)} x2={x(NOW)} y1={TOP - 8} y2={HIGH - 24} stroke="var(--ui-ink)" strokeWidth="1" />
      <text x={x(NOW) + 6} y={TOP} {...letters} fontWeight="600" fill="var(--ui-ink)">{clock(NOW)}</text>
    </svg>
  );
}

const COLUMNS: readonly Column<Train>[] = [
  { id: "id", header: "Train", value: (t) => t.id, width: 96, pinned: "start", cell: (t) => <strong {...style({ fontWeight: 600 })}>{t.id}</strong> },
  { id: "way", header: "From and to", value: (t) => `${t.from} to ${t.to}`, min: 170 },
  { id: "near", header: "Now near", value: (t) => t.near, filter: "choice", width: 140 },
  { id: "late", header: "State", value: (t) => t.late, end: false, width: 150, cell: (t) => <StatusDot status={t.late ? "warning" : "passed"} label={t.late ? `${t.late} min late` : "On time"} showLabel /> },
  { id: "taken", header: "Berths taken", value: (t) => t.taken, width: 130, cell: (t) => `${t.taken} of ${t.berths}` },
  { id: "more", header: "", value: () => null, sortable: false, width: 56, pinned: "end", cell: (t) => <Menu items={[{ label: "Write to the passengers", onSelect: () => toast(`A message to ${t.id}`) }, { label: "Hold a connection", items: [{ label: "Five minutes" }, { label: "Ten minutes" }] }, { type: "separator" }, { label: "Take it out", danger: true }]} trigger={(p) => <IconButton {...p} size="sm" label={`More for ${t.id}`} tooltip={false} tabIndex={-1}><MoreIcon /></IconButton>} /> },
];

/** The desk that watches the night trains, at twenty to one. */
export function NightDesk() {
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState("all");
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set(["NJ 40"]));
  const chosen = [...marked].at(-1) ?? "";
  const rows = useMemo(() => TRAINS.filter((t) => only === "all" || t.late > 0), [only]);
  return (
    <Theme name="dark">
      <section aria-label="A dashboard at night" {...style({ bg: "base", border: "edge line", r: "xl", overflow: "hidden", minW: 0 })}>
        <div {...style({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, px: { default: 20, md: 32 }, pt: 26, pb: 18 })}>
          <h2 {...style({ m: 0, me: "auto", font: "display", text: "title", fontSize: 26, lineHeight: "32px" })}>The line tonight</h2>
          <Badge tone="warning">3 late</Badge>
          <Segmented label="Trains" size="sm" options={[{ value: "all", label: "All" }, { value: "late", label: "Late" }]} value={only} onChange={setOnly} />
          <Button size="sm" onClick={() => toast("The next desk has your notes")}>Hand over</Button>
        </div>
        <div {...style({ px: { default: 8, md: 24 }, overflowX: "auto" })}><Night chosen={chosen} /></div>
        <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 250px" }, gap: 28, px: { default: 20, md: 32 }, pt: 18, pb: 30, alignItems: "start" })}>
          <div {...style({ display: "grid", gap: 12, minW: 0 })}>
            <SearchField label="Find a train" value={query} onChange={setQuery} placeholder="Number or city" {...style({ maxW: 260 })} />
            <DataTable label="Trains tonight" columns={COLUMNS} rows={rows} rowKey={(t) => t.id} rowLabel={(t) => t.id} query={query} selected={marked} onSelectedChange={setMarked} {...style({ h: 304 })} />
          </div>
          <div {...style({ display: "grid", gap: 24, pt: { default: 0, lg: 46 } })}>
            <Meter label="Berths taken" value={515} max={628} detail="515 of 628" />
            <Meter label="Water, NJ 40" value={0.62} low={0.25} high={0.5} best="high" detail="62 %" />
            <Meter label="Water, NJ 466" value={0.16} low={0.25} high={0.5} best="high" detail="16 %" />
            <p {...style({ m: 0, color: "ink-secondary", textWrap: "pretty" })}>NJ 466 can fill up in Leoben at 0:52. It stands there for nine minutes.</p>
          </div>
        </div>
      </section>
    </Theme>
  );
}
