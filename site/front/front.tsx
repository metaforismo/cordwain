import { Anchor, Link, style } from "cordwain";
import { Booking } from "./booking";
import { Dye } from "./dye";
import { NightDesk } from "./night";
import { Phone } from "./phone";

/** The kit at work: three screens of one railway, and the three vats that colour them. */
export default function Front() {
  return (
    <main {...style({ maxW: 1240, mx: "auto", px: { default: 16, md: 32 }, pt: { default: 28, md: 52 }, pb: 80, display: "grid", gap: { default: 32, md: 44 } })}>
      <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 460px" }, gap: { default: 28, lg: 72 }, alignItems: "end" })}>
        <div>
          <h1 {...style({ m: 0, font: "display", text: "headline", fontSize: { default: 38, md: 54 }, lineHeight: { default: "42px", md: "58px" }, letterSpacing: "-.01em", textWrap: "balance" })}>React parts that look finished before you start</h1>
          <p {...style({ mt: 18, mb: 0, maxW: 520, text: "reading", color: "ink-secondary", textWrap: "pretty" })}>Below are three screens of a railway that does not exist, made only from the kit. Use them: everything works. Then change the colours and see what stays readable.</p>
          <p {...style({ mt: 18, mb: 0, display: "flex", gap: 22 })}><Link href="./start.html">Set it up</Link><Link href="./parts.html">See all 79 parts</Link></p>
        </div>
        <Dye />
      </div>
      <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 384px" }, gap: 32, alignItems: "start" })}>
        <Booking />
        <Phone />
      </div>
      <NightDesk />
      <p {...style({ m: 0, color: "ink-tertiary" })}>For agents: <Anchor href="./llms.txt" {...style({ color: "ink-secondary" })}>llms.txt</Anchor> lists every page, and each page has the same address ending in .md.</p>
    </main>
  );
}
