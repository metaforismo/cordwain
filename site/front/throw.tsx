import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Markdown, Slider, style } from "cordwain";
import { Glide, rubberBand, springAt, useDrag } from "cordwain/motion";

const TAG = 132;
const [WIDE, HIGH, SECONDS] = [420, 150, 1.2];

/** Where the spring is over time, drawn as the seam it sews. */
function Curve({ duration, bounce }: { readonly duration: number; readonly bounce: number }) {
  const [top, bottom] = [HIGH * 0.36, HIGH - 24];
  const points = Array.from({ length: 121 }, (_, i) => {
    const t = (i / 120) * SECONDS;
    const { value } = springAt(t, 1, 0, { response: duration, damping: 1 - bounce });
    return `${((t / SECONDS) * WIDE).toFixed(1)} ${(top + value * (bottom - top)).toFixed(1)}`;
  });
  return (
    <svg viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label={`The way of the spring over ${SECONDS} seconds`} {...style({ display: "block", w: "100%", overflow: "visible" })}>
      <path d={`M0 ${top}H${WIDE}`} stroke="var(--ui-line-control)" strokeWidth="2" strokeLinecap="round" strokeDasharray=".1 7" />
      <path d={`M${points.join("L")}`} fill="none" stroke="var(--ui-thread)" strokeWidth="2.5" strokeLinejoin="round" strokeDasharray="6 3" />
      {[0, 0.4, 0.8, 1.2].map((t) => <text key={t} x={(t / SECONDS) * WIDE} y={HIGH - 2} textAnchor={t === 0 ? "start" : t === SECONDS ? "end" : "middle"} fontSize="12" fill="var(--ui-ink-tertiary)">{t} s</text>)}
    </svg>
  );
}

/** A tag to take, throw and catch, and the two numbers that say how it flies. */
export function Throw() {
  const lane = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const seam = useRef<HTMLDivElement>(null);
  const glide = useRef<Glide>(null);
  const start = useRef(0);
  const over = useRef(false);
  const [duration, setDuration] = useState(0.5);
  const [bounce, setBounce] = useState(0.4);
  const room = () => (lane.current?.clientWidth ?? 0) - TAG - 32;
  // The seam lies there from end to end. A cover moves over it one way while the seam moves back, so it is sewn up to the tag.
  const at = () => (glide.current ??= new Glide(() => [
    { element: tag.current, at: (x) => ({ transform: `translateX(${x}px)` }) },
    { element: cover.current, at: (x) => ({ transform: `translateX(${x}px)` }) },
    { element: seam.current, at: (x) => ({ transform: `translateX(${-x}px)` }) },
  ]));
  const send = (far: boolean, velocity?: number) => {
    over.current = far;
    at().to(far ? room() : 0, { duration, bounce, ...(velocity !== undefined && { velocity }) });
  };
  const drag = useDrag({
    onStart: () => { at().stop(); start.current = at().value; },
    onMove: ({ dx }) => {
      const [x, end] = [start.current + dx, room()];
      at().set(x < 0 ? rubberBand(x, 160) : x > end ? end + rubberBand(x - end, 160) : x);
    },
    onEnd: ({ vx, cancelled }) => send(cancelled ? over.current : at().value + vx * 0.12 > room() / 2, vx),
  });
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => over.current && at().set(room()));
    watch.observe(lane.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => () => glide.current?.clear(), []);
  const busy = () => {
    send(!over.current);
    // Two frames later, when it is on its way, nothing else on this page can happen for a while.
    requestAnimationFrame(() => requestAnimationFrame(() => { const end = performance.now() + 500; while (performance.now() < end); }));
  };
  return (
    <section aria-label="A tag to throw" {...style({ display: "grid", gap: 24 })}>
      <div ref={lane} dir="ltr" {...style({ position: "relative", h: 148, overflow: "hidden", bg: "raised", border: "edge line", r: "xl" })}>
        <div aria-hidden="true" {...style({ position: "absolute", insetX: 32, top: "calc(50% - 1px)", h: 2, backgroundImage: "radial-gradient(circle, $line-control 1px, transparent 1.45px)", backgroundSize: "8px 100%", backgroundRepeat: "round" })} />
        <div aria-hidden="true" {...style({ position: "absolute", insetX: 32, insetY: 0, overflow: "hidden" })}>
          <div ref={cover} {...style({ position: "absolute", insetY: 0, end: "100%", w: "100%", overflow: "hidden" })}>
            <div ref={seam} {...style({ position: "absolute", top: "calc(50% - 1px)", start: "100%", w: "100%", h: 2, backgroundImage: "linear-gradient(105deg, $thread 5px, transparent 0)", backgroundSize: "8px 100%", backgroundRepeat: "round" })} />
          </div>
        </div>
        <div ref={tag} aria-hidden="true" onPointerDown={drag.onPointerDown} {...style({
          position: "absolute", start: 16, top: "calc(50% - 32px)", w: 132, h: 64, display: "flex", alignItems: "center", gap: 14, ps: 16, r: "lg", bg: "accent", color: "on-accent", text: "label", shadow: "crease", cursor: { default: "grab", press: "grabbing" }, touchAction: "pan-y", userSelect: "none",
          "::before": { content: '""', size: 12, r: "full", bg: "raised", shadow: "groove", shrink: 0 },
        })}>Throw me</div>
      </div>
      <div {...style({ display: "grid", columns: { default: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 40, alignItems: "center" })}>
        <Curve duration={duration} bounce={bounce} />
        <div {...style({ display: "grid", gap: 20 })}>
          <label {...style({ display: "grid", gap: 6, text: "label" })}>Duration<Slider label="Duration" value={duration} onChange={setDuration} min={0.15} max={1} step={0.05} format={(v) => `${v.toFixed(2)} s`} /></label>
          <label {...style({ display: "grid", gap: 6, text: "label" })}>Bounce<Slider label="Bounce" value={bounce} onChange={setBounce} min={0} max={0.7} step={0.05} format={(v) => v.toFixed(2)} /></label>
          <div {...style({ display: "flex", flexWrap: "wrap", gap: 10 })}><Button onClick={() => send(!over.current)}>Send it over</Button><Button variant="quiet" onClick={busy}>Send it, then freeze the page</Button></div>
        </div>
      </div>
      <Markdown>{`\`\`\`ts\nglide.to(end, { velocity: vx, duration: ${duration.toFixed(2)}, bounce: ${bounce.toFixed(2)} });\n\`\`\``}</Markdown>
    </section>
  );
}
