import { useState } from "react";
import { Badge, Button, Card, Grid, ScrollArea, Separator, Splitter, Stack } from "cordwain";
import type { Pages } from "./type";

const still = () => undefined;

export const pages: Pages = {
  Stack: {
    when: "For things one after the other, down or with `row` across. The space is between them, so nothing has a margin of its own.",
    Show() {
      return (
        <Stack gap={14} style={{ width: 280 }}>
          <Stack row justify="between"><strong>NJ 40</strong><Badge tone="success">On time</Badge></Stack>
          <span>Vienna 19:23, Florence 6:18</span>
          <Stack row gap={8}><Button size="sm">Stops</Button><Button size="sm" variant="quiet">Berths</Button></Stack>
        </Stack>
      );
    },
    reads: "Nothing of its own. With `as` it can be a list, a section or a navigation.",
    yes: { say: "Put close what belongs together, and the rest further away.", Show() { return <Stack gap={18}><Stack gap={2}><strong>Florence</strong><span>6:18</span></Stack><Button size="sm">Book</Button></Stack>; } },
    no: { say: "Use one space for everything.", Show() { return <Stack gap={18}><strong>Florence</strong><span>6:18</span><Button size="sm">Book</Button></Stack>; } },
  },
  Grid: {
    when: "For things of one kind side by side. With `min` it finds the number of columns from the room it has, without a breakpoint.",
    Show() {
      return (
        <Grid min={150} gap={12} style={{ width: "100%" }}>
          {["Florence", "Hamburg", "Zürich", "Kraków", "Venice", "Brussels"].map((city, i) => <Card key={city} title={city}>From € {49 + i * 10}</Card>)}
        </Grid>
      );
    },
    reads: "Nothing of its own. With `as=\"ul\"` it is a list.",
    yes: { say: "Say how narrow one may become, and let it count.", Show() { return <Grid min={90} gap={8}><Card title="A" /><Card title="B" /><Card title="C" /></Grid>; } },
    no: { say: "Fix six columns and hope for a wide screen.", Show() { return <Grid columns={6} gap={4}>{["Florence", "Hamburg", "Zürich", "Kraków", "Venice", "Brussels"].map((c) => <Card key={c} title={c} />)}</Grid>; } },
  },
  ScrollArea: {
    when: "For a part of the page that scrolls by itself. The bars are those of the system, and a shade at the edge says that there is more.",
    Show() {
      return (
        <ScrollArea label="Rules of the night" style={{ height: 150, width: 320 }}>
          <div style={{ padding: "4px 14px" }}>
            {["Lights go down at eleven.", "The corridor is for passing, not for talking.", "Whoever has the lower berth decides about the blind.", "The conductor keeps your passport until morning, so that nobody wakes you at the border.", "Coffee is at six, tea when you ask."].map((rule) => <p key={rule}>{rule}</p>)}
          </div>
        </ScrollArea>
      );
    },
    keys: [["Tab", "To it, when there is something to scroll"], ["ArrowDown", "Scrolls"], ["Space", "One page on"]],
    reads: "A region with its label.",
    yes: { say: "Cut a line at the edge, so the eye knows there is more.", Show() { return <ScrollArea label="Rules" style={{ height: 64 }}><p>Lights go down at eleven.</p><p>The corridor is for passing.</p><p>Coffee is at six.</p></ScrollArea>; } },
    no: { say: "Put one that scrolls into another that scrolls.", Show() { return <ScrollArea label="Outer" style={{ height: 80 }}><ScrollArea label="Inner" style={{ height: 60 }}><p>Lights go down at eleven.</p><p>Coffee is at six.</p></ScrollArea><p>More</p></ScrollArea>; } },
  },
  Separator: {
    when: "Between groups that space alone does not part, as in a bar of tools or before the word or.",
    Show() {
      return (
        <Stack gap={16} style={{ width: 280 }}>
          <Button variant="primary">Pay with the card on file</Button>
          <Separator>or</Separator>
          <Button>Use another card</Button>
        </Stack>
      );
    },
    reads: "A separator. With a word in it, the word.",
    yes: { say: "Try space first.", Show() { return <Stack gap={20}><span>Vienna 19:23</span><span>Florence 6:18</span></Stack>; } },
    no: { say: "Put a line under every line.", Show() { return <Stack gap={6}><span>Vienna</span><Separator /><span>19:23</span><Separator /><span>Platform 7</span><Separator /></Stack>; } },
  },
  Splitter: {
    when: "For two parts of an app whose sizes people want to decide: a list and its details, a text and its picture. On a phone show one after the other.",
    Show() {
      const [size, setSize] = useState(190);
      return (
        <div style={{ width: "100%", height: 180 }}>
          <Splitter label="Width of the list" size={size} defaultSize={190} min={120} max={320} onChange={setSize}>
            <Card title="Trains" sunk style={{ height: "100%" }}>NJ 40, NJ 41, NJ 42</Card>
            <Card title="NJ 40" style={{ height: "100%" }}>Vienna to Florence, on time.</Card>
          </Splitter>
        </div>
      );
    },
    keys: [["ArrowRight", "Wider"], ["ArrowLeft", "Narrower"], ["Home", "As narrow as it goes"], ["End", "As wide as it goes"], ["Enter", "Back to where it was made to be"], ["Escape", "While it is pulled, takes it back"]],
    reads: "A separator with its label and how wide the first part is.",
    yes: { say: "Remember where people put it.", Show() { return <div style={{ height: 70 }}><Splitter label="List" size={90} defaultSize={90} min={60} max={150} onChange={still}><Card title="Trains" sunk /><Card title="NJ 40" /></Splitter></div>; } },
    no: { say: "Use it where one size is right for all.", Show() { return <Stack row gap={4}><Button size="sm">OK</Button><Separator upright /><Button size="sm">Cancel</Button></Stack>; } },
  },
};
