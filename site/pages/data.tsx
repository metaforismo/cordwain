import { useState } from "react";
import { DataTable, FileIcon, FolderIcon, List, SearchField, Stack, StatusDot, Table, Tree, VirtualList, type Column, type TreeNode } from "cordwain";
import type { Pages } from "./type";

interface Train {
  readonly id: string;
  readonly to: string;
  readonly late: number;
  readonly berths: number;
}
const CITIES = ["Florence", "Hamburg", "Zürich", "Kraków", "Venice", "Brussels"];
const TRAINS: readonly Train[] = Array.from({ length: 5000 }, (_, i) => ({ id: `NJ ${40 + i}`, to: CITIES[(i * 7) % 6]!, late: (i * 13) % 9 > 5 ? (i * 31) % 47 : 0, berths: (i * 17) % 60 }));
const COLUMNS: readonly Column<Train>[] = [
  { id: "id", header: "Train", value: (t) => t.id, width: 100, pinned: "start" },
  { id: "to", header: "To", value: (t) => t.to, filter: "choice" },
  { id: "late", header: "Late", value: (t) => t.late, width: 140, end: false, cell: (t) => <StatusDot status={t.late ? "warning" : "passed"} label={t.late ? `${t.late} min` : "On time"} showLabel /> },
  { id: "berths", header: "Free berths", value: (t) => t.berths, width: 120 },
];
const still = () => undefined;
const FEW = TRAINS.slice(0, 3);

export const pages: Pages = {
  Table: {
    when: "For facts to be read: prices, measures, a bill. It has no keys of its own, so nothing is in the way.",
    Show() {
      const prices = [{ id: "a", what: "Sleeper", one: 129, two: 219 }, { id: "b", what: "Breakfast", one: 12, two: 24 }, { id: "c", what: "Bicycle", one: 9, two: 18 }];
      return (
        <Table
          label="Vienna to Florence" rows={prices} rowKey={(p) => p.id} sums={{ one: "€ 200", two: "€ 352" }}
          columns={[
            { id: "what", header: "What", value: (p) => p.what },
            { id: "one", header: "One person", value: (p) => p.one, cell: (p) => `€ ${p.one}`, width: 120 },
            { id: "two", header: "Two", value: (p) => p.two, cell: (p) => `€ ${p.two}`, width: 100 },
          ]}
        />
      );
    },
    reads: "A table with its label, and each cell with the header of its column and its row.",
    yes: { say: "Put numbers under each other at the end.", Show() { return <Table label="Prices" rows={FEW} rowKey={(t) => t.id} columns={[{ id: "to", header: "To", value: (t) => t.to }, { id: "n", header: "Berths", value: (t) => t.berths }]} />; } },
    no: { say: "Use it to put things beside each other. That is a `Grid`.", Show() { return <Table label="Contact" hideLabel rows={[{ id: "a" }]} rowKey={(t) => t.id} columns={[{ id: "a", header: "Write to us", value: () => "desk@example.com" }, { id: "b", header: "Call us", value: () => "01 234 56" }]} />; } },
  },
  DataTable: {
    when: "For rows people work with: sort, filter, mark, open. It draws only what is in sight, so a hundred thousand rows are no slower than fifty.",
    Show() {
      const [query, setQuery] = useState("");
      const [marked, setMarked] = useState<ReadonlySet<string>>(new Set(["NJ 41"]));
      return (
        <Stack style={{ width: "100%" }}>
          <SearchField label="Find a train" value={query} onChange={setQuery} placeholder="City or number" style={{ width: 240 }} />
          <DataTable label="Trains" columns={COLUMNS} rows={TRAINS} rowKey={(t) => t.id} query={query} selected={marked} onSelectedChange={setMarked} style={{ height: 300 }} />
        </Stack>
      );
    },
    keys: [["Tab", "Into the table and out of it, as one stop"], ["ArrowDown", "The cell below"], ["ArrowRight", "The next cell"], ["Home", "The first cell of the row"], ["Mod Home", "The first cell of all"], ["PageDown", "One page on"], ["Space", "Marks the row"], ["Mod A", "Marks all"], ["Enter", "On a header sorts, on a row opens it"]],
    reads: "A grid with its label and how many rows it has in all. Each cell with its column, and whether the row is marked. A new order is said.",
    yes: { say: "Show the state with a word beside the colour.", Show() { return <StatusDot status="warning" label="12 min late" showLabel />; } },
    no: { say: "Give every column the same width and none a meaning.", Show() { return <Table label="Rows" hideLabel rows={FEW} rowKey={(t) => t.id} columns={[{ id: "a", header: "Field 1", value: (t) => t.id }, { id: "b", header: "Field 2", value: (t) => t.to }]} />; } },
  },
  List: {
    when: "For rows of which one is chosen, and its details stand beside it: messages, files, trains.",
    Show() {
      const [chosen, setChosen] = useState<string | null>("NJ 42");
      return (
        <List
          label="Trains tonight" items={TRAINS} itemKey={(t) => t.id} itemLabel={(t) => `${t.id} to ${t.to}`} selected={chosen} onSelect={(t) => setChosen(t.id)}
          style={{ height: 230, width: 300 }}
        />
      );
    },
    keys: [["ArrowDown", "Chooses the next one"], ["Home", "The first"], ["End", "The last"], ["PageDown", "One page on"], ["A to Z", "Goes to what begins with these letters"]],
    reads: "A list box with its label, each row with its place among all of them, and whether it is chosen.",
    yes: { say: "Lead each row with what tells it from the others.", Show() { return <List label="Trains" items={FEW} itemKey={(t) => t.id} itemLabel={(t) => `${t.id} to ${t.to}`} selected="NJ 41" onSelect={still} style={{ height: 100 }} />; } },
    no: { say: "Begin every row with the same word.", Show() { return <List label="Trains" items={FEW} itemKey={(t) => t.id} itemLabel={(t) => `Night train number ${t.id}`} selected="NJ 41" onSelect={still} style={{ height: 100 }} />; } },
  },
  VirtualList: {
    when: "For very many rows of your own making, of any height, that are only read. When rows can be chosen, use a `List`.",
    Show() {
      return (
        <VirtualList
          label="Everything that happened tonight" count={100_000} rowHeight={(i) => (i % 4 ? 32 : 48)} style={{ height: 230, width: 320 }}
          render={(i) => <div style={{ padding: "6px 14px" }}>Signal {(i + 1).toLocaleString("en")} {i % 4 ? "passed" : "passed, and the train waited for another one"}</div>}
        />
      );
    },
    keys: [["ArrowDown", "Scrolls, once it has the focus"], ["PageDown", "One page on"], ["End", "To the end"]],
    reads: "A list with its label. Each row knows its place among all of them, also when only twenty exist.",
    yes: { say: "Tell the height of a row when you know it.", Show() { return <VirtualList label="Signals" count={50} rowHeight={28} render={(i) => <div style={{ padding: "4px 12px" }}>Signal {i + 1}</div>} style={{ height: 90 }} />; } },
    no: { say: "Take it for thirty rows. Plain ones can be searched with the browser.", Show() { return <VirtualList label="Classes" count={2} rowHeight={28} render={(i) => <div style={{ padding: "4px 12px" }}>Class {i + 1}</div>} style={{ height: 90 }} />; } },
  },
  Tree: {
    when: "For things inside things, to any depth: folders, places, parts. For two levels, headings over lists are easier.",
    Show() {
      const nodes: readonly TreeNode[] = [
        { id: "at", label: "Austria", children: [{ id: "vie", label: "Vienna", children: [{ id: "hbf", label: "Main station" }, { id: "west", label: "West station" }] }, { id: "vil", label: "Villach" }] },
        { id: "it", label: "Italy", children: [{ id: "bol", label: "Bologna" }, { id: "flo", label: "Florence" }] },
      ];
      const [open, setOpen] = useState<ReadonlySet<string>>(new Set(["at", "vie"]));
      const [station, setStation] = useState<string | null>("hbf");
      return (
        <Tree
          label="Stations" nodes={nodes} expanded={open} onExpandedChange={setOpen} selected={station} onSelect={(n) => setStation(n.id)} style={{ height: 210, width: 280 }}
          render={(n) => <Stack row gap={7}>{n.children ? <FolderIcon /> : <FileIcon />}{n.label}</Stack>}
        />
      );
    },
    keys: [["ArrowDown", "The next row in sight"], ["ArrowRight", "Opens it, or goes to the first inside"], ["ArrowLeft", "Closes it, or goes to what it is in"], ["Enter", "Chooses it"], ["A to Z", "Goes to what begins with these letters"]],
    reads: "A tree with its label, each row with its level, its place, and whether it is open.",
    yes: { say: "Open the way to what is chosen.", Show() { return <Tree label="Stations" nodes={[{ id: "a", label: "Austria", children: [{ id: "b", label: "Vienna" }] }]} expanded={new Set(["a"])} onExpandedChange={still} selected="b" onSelect={still} style={{ height: 80 }} />; } },
    no: { say: "Put one thing into each level.", Show() { return <Tree label="Stations" nodes={[{ id: "a", label: "World", children: [{ id: "b", label: "Europe", children: [{ id: "c", label: "Austria" }] }] }]} expanded={new Set(["a", "b"])} onExpandedChange={still} selected={null} onSelect={still} style={{ height: 100 }} />; } },
  },
};
