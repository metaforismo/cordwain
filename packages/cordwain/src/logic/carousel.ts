import { useEffect, useRef, useState } from "react";
import { isRtl, reducedMotion, useLatest } from "./dom";
import { useDrag } from "./drag";
import { Spring } from "./spring";

/** Things side by side in a row that scrolls. A finger has the browser's own scrolling, a mouse can pull and throw it. */
export function useCarousel(count: number) {
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [ends, setEnds] = useState({ start: true, end: false });
  const from = useRef(0);
  const spring = useRef<Spring>(null);
  const slides = () => [...(row.current?.children ?? [])] as HTMLElement[];
  /** Where the row stands when a slide is at its start. Below zero from right to left, as `scrollLeft` is. */
  const placeOf = (i: number) => {
    const el = row.current!;
    const all = slides();
    const most = el.scrollWidth - el.clientWidth;
    const away = Math.abs((all[i]?.offsetLeft ?? 0) - (all[0]?.offsetLeft ?? 0) + (isRtl(el) && all[i] && all[0] ? all[i].offsetWidth - all[0].offsetWidth : 0));
    return Math.min(most, away) * (isRtl(el) ? -1 : 1);
  };
  const look = useLatest(() => {
    const el = row.current;
    if (!el) return;
    const x = Math.abs(el.scrollLeft);
    const most = el.scrollWidth - el.clientWidth;
    let near = 0;
    slides().forEach((_, i) => {
      if (Math.abs(Math.abs(placeOf(i)) - x) < Math.abs(Math.abs(placeOf(near)) - x) - 0.5) near = i;
    });
    // At the very end it is the last one that people mean, even when it cannot reach the start.
    if (most > 1 && x >= most - 1) near = Math.max(near, count - 1);
    setAt(near);
    setEnds((old) => (old.start === x < 1 && old.end === x >= most - 1 ? old : { start: x < 1, end: x >= most - 1 }));
  });
  useEffect(() => {
    const el = row.current;
    if (!el) return undefined;
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(el);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener("scroll", look);
      spring.current?.stop();
    };
  }, [look, count]);

  const glide = (x: number, velocity = 0) => {
    const el = row.current!;
    // Snapping would pull against the hand and against the throw.
    el.style.scrollSnapType = "none";
    const move = (spring.current ??= new Spring(el.scrollLeft, (v) => {
      if (row.current) row.current.scrollLeft = v;
    }));
    if (!move.moving) move.value = el.scrollLeft;
    move.to(x, { velocity, response: 0.42, done: () => { el.style.scrollSnapType = ""; } });
  };
  const go = (i: number) => {
    const to = Math.max(0, Math.min(count - 1, i));
    row.current?.scrollTo({ left: placeOf(to), behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const drag = useDrag({
    threshold: 5,
    late: true,
    onStart: (e) => {
      if (e.pointerType !== "mouse" || !row.current) return false;
      // Caught on its way.
      spring.current?.stop();
      from.current = row.current.scrollLeft;
      return true;
    },
    onMove: ({ dx }) => {
      if (!row.current) return;
      row.current.style.scrollSnapType = "none";
      row.current.scrollLeft = from.current - dx;
    },
    onEnd: ({ vx, cancelled }) => {
      const el = row.current;
      if (!el) return;
      if (cancelled) return glide(from.current);
      // Where it would roll out, then the slide that is nearest to there.
      const out = el.scrollLeft - vx * 0.22;
      const places = slides().map((_, i) => placeOf(i));
      const to = places.reduce((best, p) => (Math.abs(p - out) < Math.abs(best - out) ? p : best), places[0] ?? 0);
      return glide(to, -vx);
    },
  });
  return { at, ends, go, rowProps: { ref: row, onPointerDown: drag.onPointerDown, onDragStart: (e: { preventDefault: () => void }) => e.preventDefault() } as const };
}
