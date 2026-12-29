import { useEffect, useState } from "react";
import { Accordion, Avatar, Badge, Button, Card, Carousel, Collapsible, Icon, Image, Markdown, Stack, VisuallyHidden } from "cordwain";
import type { Pages } from "./type";

const LETTER = `# Good evening

Your berth is **42**, a lower one. Before you sleep:

- Hang your card on the door, and coffee comes at *six*
- In Villach some carriages are taken off, so there is noise at 23:41

| Stop | Time |
|:--|--:|
| Bologna | 4:52 |
| Florence | 6:18 |
`;
const HILLS = ["#C9D3D9", "#8FA3AD", "#4B6472", "#22343F"];
/** A drawn view from a window, so that the page needs no picture from elsewhere. */
const view = (moon: number, sky: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="${sky}"/><circle cx="${moon}" cy="46" r="13" fill="#F4E9CF"/>${HILLS.map((c, i) => `<path d="M0 ${96 + i * 24}q50-${34 - i * 5} 100-8t100 2 100-10V200H0z" fill="${c}" opacity="${0.5 + i * 0.16}"/>`).join("")}</svg>`)}`;

export const pages: Pages = {
  Card: {
    when: "For one thing with what belongs to it, when several such things stand side by side. A page of only one card is a page with a needless line around it.",
    Show() {
      return (
        <Card
          title="Vienna to Florence" description="Every night but Tuesday, eleven hours." aside={<Badge tone="success">Berths free</Badge>} style={{ width: 340 }}
          footer={<><Button size="sm" variant="primary">Book a berth</Button><Button size="sm" variant="quiet">See the stops</Button></>}
        >
          From € 59. Breakfast is included in the sleeper.
        </Card>
      );
    },
    reads: "The title as a heading, then the rest. With `href` the whole card can be pressed, but only the title is read as the link.",
    yes: { say: "Give each card one thing and one main action.", Show() { return <Card title="Florence" footer={<Button size="sm" variant="primary">Book</Button>}>From € 59</Card>; } },
    no: { say: "Put cards into cards.", Show() { return <Card title="Italy"><Card title="Florence"><Card title="Sleeper" /></Card></Card>; } },
  },
  Accordion: {
    when: "For several parts of which people read one or two, such as questions and answers. What everybody must read stays open on the page.",
    Show() {
      return (
        <Accordion startsOpen={["dog"]} style={{ width: "100%", maxWidth: 440 }} items={[
          { id: "dog", title: "May I bring a dog?", content: "Yes, when you book the whole cabin. A small one in a bag may come into any carriage." },
          { id: "late", title: "What if the train is late?", content: "From one hour on you get a quarter of the price back, from two hours half of it." },
          { id: "snore", title: "What if somebody snores?", content: "There are earplugs in the drawer under your pillow." },
        ]} />
      );
    },
    keys: [["Enter", "Opens or closes it"], ["ArrowDown", "To the next title"], ["Home", "To the first"], ["End", "To the last"]],
    reads: "Each title as a heading with a button in it, and whether it is open. The browser's own search also finds what is closed.",
    yes: { say: "Write titles that people would ask.", Show() { return <Accordion items={[{ id: "a", title: "May I bring a dog?", content: "" }, { id: "b", title: "What if the train is late?", content: "" }]} />; } },
    no: { say: "Hide what costs money.", Show() { return <Accordion items={[{ id: "a", title: "Further information", content: "" }]} />; } },
  },
  Collapsible: {
    when: "For one part that most people can do without. For several in a row use an `Accordion`.",
    Show() {
      return <Collapsible label="What the price is made of" style={{ width: 300 }}>Berth € 129, breakfast € 12, tax € 14.10.</Collapsible>;
    },
    keys: [["Enter", "Opens or closes it"]],
    reads: "A button and whether it is open.",
    yes: { say: "Say what is behind it.", Show() { return <Collapsible label="What the price is made of">€ 129</Collapsible>; } },
    no: { say: "Call it more.", Show() { return <Collapsible label="More">€ 129</Collapsible>; } },
  },
  Carousel: {
    when: "For things of one kind that people look through, such as pictures of a cabin. It never moves by itself. What everybody should see does not belong on the third slide.",
    Show() {
      const views = [["Semmering, 20:40", 60, "#3B4C63"], ["Wörthersee, 23:10", 150, "#2C3A52"], ["Po valley, 4:20", 220, "#5B5F7E"], ["Before Florence, 6:00", 260, "#C98F7A"]] as const;
      return (
        <Carousel label="From the window" slide="46%" style={{ width: "100%" }}>
          {views.map(([name, moon, sky]) => <Card key={name} title={name} media={<Image src={view(moon, sky)} alt={`Hills at night, seen from the train. ${name}`} ratio={3 / 2} />} />)}
        </Carousel>
      );
    },
    keys: [["Tab", "To the arrows, and to what is in the slides"], ["ArrowRight", "On the row, one slide on"]],
    reads: "A carousel with its label, each slide with its place, and the arrows with where they lead.",
    yes: { say: "Let the next one show at the edge.", Show() { return <Carousel label="Views" slide="70%"><Image src={view(60, "#3B4C63")} alt="Hills" ratio={2} /><Image src={view(200, "#5B5F7E")} alt="Plain" ratio={2} /></Carousel>; } },
    no: { say: "Fill the first screen with one that turns by itself.", Show() { return <Image src={view(150, "#2C3A52")} alt="One of nine offers" ratio={2} />; } },
  },
  Image: {
    when: "For every picture. It keeps its place while it loads, and shows its `alt` when it does not come.",
    Show() {
      return (
        <Stack row wrap>
          <Image src={view(150, "#2C3A52")} alt="The Wörthersee at night, seen from the train" ratio={3 / 2} style={{ width: 210 }} />
          <Image src="./not-there.jpg" alt="The dining car in 1931" ratio={3 / 2} style={{ width: 210 }} />
        </Stack>
      );
    },
    reads: "The `alt`. For a picture that says nothing, `alt=\"\"` keeps it silent.",
    yes: { say: "Write what the picture tells.", Show() { return <Image src={view(60, "#3B4C63")} alt="Hills at night, seen from the train" ratio={2} />; } },
    no: { say: "Write the name of the file.", Show() { return <Image src="./no.jpg" alt="IMG_4021.jpg" ratio={2} />; } },
  },
  Avatar: {
    when: "For a person or an agent, beside their name. Alone it is only clear to people who know each other.",
    Show() {
      return (
        <Stack row gap={14}>
          <Avatar name="Livia Brandt" size={40} present />
          <Avatar name="Tomás Rivera" size={32} />
          <Avatar name="Aiko Tanaka" />
          <Avatar name="Timetable" kind="agent" size={32} />
        </Stack>
      );
    },
    reads: "The name, and with `present` that they are here.",
    yes: { say: "Put the name beside it.", Show() { return <Stack row><Avatar name="Livia Brandt" size={32} /><span>Livia Brandt</span></Stack>; } },
    no: { say: "Leave people to guess from two letters.", Show() { return <Stack row><Avatar name="L B" size={32} /><Avatar name="T R" size={32} /></Stack>; } },
  },
  Icon: {
    when: "For signs of your own, drawn on a grid of 16 with a line of 1.5. The kit's own are exported by name, such as `SearchIcon`.",
    Show() {
      return (
        <Stack row gap={22}>
          <Icon path="M3.5 13V4.5h9V13M3.5 9.5h9M5.5 9.5v-2.5h2.5v2.5" size={32} label="Berth" />
          <Icon path="M12.5 9.800A5 5 0 1 1 6.200 3.5a4 4 0 0 0 6.300 6.300z" size={32} label="Night" />
        </Stack>
      );
    },
    reads: "Nothing, unless it has a `label`. Beside a word it needs none.",
    yes: { say: "Give it a label when it stands alone.", Show() { return <Icon path="M12.5 9.800A5 5 0 1 1 6.200 3.5a4 4 0 0 0 6.300 6.300z" size={24} label="Night" />; } },
    no: { say: "Use a sign that needs a legend.", Show() { return <Icon path="M3 3l10 10M3 8h10M8 3v4" size={24} />; } },
  },
  Markdown: {
    when: "For text that people or models write, also while it is still being written. Nothing in it can become HTML or run.",
    Show() {
      const [length, setLength] = useState(LETTER.length);
      useEffect(() => {
        if (length >= LETTER.length) return undefined;
        const timer = setTimeout(() => setLength(length + 3), 20);
        return () => clearTimeout(timer);
      }, [length]);
      return (
        <Stack gap={14} style={{ width: "100%", maxWidth: 440 }}>
          <Markdown level={3} streaming={length < LETTER.length}>{LETTER.slice(0, length)}</Markdown>
          <Button size="sm" onClick={() => setLength(1)}>Write it again</Button>
        </Stack>
      );
    },
    reads: "Headings, lists and tables as what they are. `level` puts its headings under those of your page.",
    yes: { say: "Set `level` to one below the heading above it.", Show() { return <Markdown level={4}>{"#### Before you sleep\n\nHang your card on the *door*."}</Markdown>; } },
    no: { say: "Allow `images` for text you do not trust. The address of a picture can carry something out.", Show() { return <Markdown>{"![a picture](https://example.com/?secret=42)"}</Markdown>; } },
  },
  VisuallyHidden: {
    when: "For words that eyes get from the look of a page, but a screen reader would miss.",
    Show() {
      return <Badge tone="warning">12<VisuallyHidden> minutes late</VisuallyHidden></Badge>;
    },
    reads: "Its text, in its place.",
    yes: { say: "Complete what the eye completes.", Show() { return <span>€ 59<VisuallyHidden> for one person</VisuallyHidden></span>; } },
    no: { say: "Hide a whole explanation. When some need it, show it to all.", Show() { return <Button>Book<VisuallyHidden> , which costs € 59 and cannot be undone</VisuallyHidden></Button>; } },
  },
};
