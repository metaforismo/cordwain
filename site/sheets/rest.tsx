import { useEffect, useState } from "react";
import { Accordion, Badge, Button, Card, Carousel, Collapsible, Grid, Icon, Image, Markdown, ScrollArea, Stack, style } from "cordwain";
import { Line, Part, Sheet } from "./parts";

const TEXT = `## Care of cordovan

Shell cordovan is *not* a skin but a muscle, so it **rolls instead of creasing**. Three things keep it for decades:

1. Brush it after every wearing, with \`horsehair\`
2. Give it a day of rest
   - with trees in it
   - away from the radiator
3. Let us see it once a year. [Book a visit](/visits)

- [x] Heels turned
- [ ] New laces

> A shoe that is looked after gets better. Most things only get older.

| Work | Days | Price |
|:--|--:|--:|
| Half sole | 5 | € 95 |
| Full sole and heel, stitched again by hand | 14 | € 240 |

\`\`\`ts
const pair = await order({ last: "Moreau", leather: "cordovan", welt: "270 degrees", sole: "oak bark tanned" });
await pair.ready();
\`\`\`
`;
/** A drawn picture, so the sheet needs no file: a last from the side, on a coloured ground. */
const picture = (ground: string, ink: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="${ground}"/><path d="M52 138c-6-30 2-66 18-74 18-9 38 4 48 24 12 22 38 26 70 32 36 7 62 14 62 28 0 8-10 10-26 10H78c-16 0-23-6-26-20z" fill="${ink}"/><path d="M58 146h190" stroke="${ground}" stroke-width="2.4" stroke-dasharray="7 4"/></svg>`)}`;
const PAIRS = [["Derby, colour 8", "#D9C7BD", "#4A1D22"], ["Oxford, black", "#C9CFD2", "#1F2224"], ["Loafer, snuff", "#D8D2BE", "#6B4A2C"], ["Monk, green", "#CBD3C6", "#2F4634"], ["Boot, navy", "#CDD0DC", "#25304C"], ["Slipper, plum", "#DACBD6", "#4B2743"]] as const;

function Written() {
  const [n, setN] = useState(TEXT.length);
  useEffect(() => {
    if (n >= TEXT.length) return undefined;
    const t = setTimeout(() => setN(n + 3), 16);
    return () => clearTimeout(t);
  }, [n]);
  return <Stack gap={14}><Markdown streaming={n < TEXT.length} level={3}>{TEXT.slice(0, n)}</Markdown><div><Button size="sm" onClick={() => setN(1)}>Write it again</Button></div></Stack>;
}
export function Rest() {
  return (
    <Sheet>
      <Part name="Accordion">
        <Grid min={380} gap={32}>
          <Accordion startsOpen={["b"]} items={[
            { id: "a", title: "How long does a first pair take?", content: "Nine weeks, with two fittings in between." },
            { id: "b", title: "What if they do not fit?", aside: <Badge tone="accent">Asked often</Badge>, content: "We change the last and make them again. It happens with one pair in thirty, mostly because a foot was swollen on the day of the measuring." },
            { id: "c", title: "A name that is far too long for the place it is in, because somebody wrote a whole sentence", content: "Yes." },
            { id: "d", title: "Closed for now", content: "", disabled: true },
          ]} />
          <Stack gap={10}>
            <Collapsible label="Measures of the left foot" startsOpen><div {...style({ p: 14, r: "md", bg: "raised", border: "edge line", text: "body" })}>Ball 24.6 cm, instep 25.1 cm, heel 33.8 cm</div></Collapsible>
            <Collapsible label="Measures of the right foot">The same.</Collapsible>
          </Stack>
        </Grid>
      </Part>
      <Part name="Carousel">
        <Carousel label="Pairs of this month" slide="38%">
          {PAIRS.map(([name, ground, ink]) => <Card key={name} title={name} media={<Image src={picture(ground, ink)} alt={`${name}, from the side`} ratio={3 / 2} {...style({ r: 0 })} />} />)}
        </Carousel>
      </Part>
      <Part name="Image">
        <Grid columns={3}>
          <Image src={picture("#D9C7BD", "#4A1D22")} alt="A derby from the side" ratio={3 / 2} />
          <Image src="/there-is-no-such-picture.jpg" alt="The workshop in 1931, with the whole family in front of it" ratio={3 / 2} />
          <Image src="https://10.255.255.1/never.jpg" alt="Never comes" ratio={3 / 2} until="#D8C3B4" />
        </Grid>
      </Part>
      <Part name="Scroll">
        <Line start>
          <ScrollArea label="Rules of the house" {...style({ h: 150, w: 300, r: "md", border: "edge line", bg: "raised", overflow: "hidden" })}>
            <p {...style({ m: 0, p: 16, text: "body" })}>{"We answer every letter. We keep your last for ten years. We say what it costs before we begin, and it does not change. We do not work on Sundays. We mend what others made. ".repeat(3)}</p>
          </ScrollArea>
          <ScrollArea label="Leathers" sideways {...style({ w: 360, r: "md", border: "edge line", bg: "raised", overflow: "hidden" })}>
            <Stack row gap={8} {...style({ p: 14 })}>{["Box calf", "Shell cordovan", "Suede", "Scotch grain", "Kudu", "Deer", "Peccary"].map((l) => <Badge key={l}>{l}</Badge>)}</Stack>
          </ScrollArea>
          <Icon path="M3 12c0-6 2-9 4-9 1.500 0 2 3 6 5v4z" size={32} label="A shoe" />
        </Line>
      </Part>
      <Part name="Markdown"><Written /></Part>
    </Sheet>
  );
}
