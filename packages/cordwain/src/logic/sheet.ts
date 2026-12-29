import { useLayoutEffect, useRef } from "react";
import { useDialog, type DialogOptions } from "./dialog";
import { isRtl, useLatest } from "./dom";
import { useDrag } from "./drag";
import { Glide } from "./glide";
import { rubberBand, Speed } from "./spring";

export interface SheetOptions extends Pick<DialogOptions, "open" | "onClose"> {
  readonly side: "bottom" | "start" | "end";
  readonly stops?: readonly number[];
}

/** Where a throw would come to rest by itself. */
const project = (velocity: number) => velocity * 0.12;

/** A sheet is one number: how far it is from being fully open, in pixels. A spring moves it, or a finger. */
export function useSheet({ open, onClose, side, stops }: SheetOptions) {
  const body = useRef<HTMLDivElement>(null);
  const spring = useRef<Glide>(null);
  const start = useRef(0);
  /** Which of its places it is at or on its way to. None while a finger has it or it leaves. */
  const place = useRef(-1);
  const below = side === "bottom";

  const size = () => {
    const el = dialog.ref.current;
    return el ? (below ? el.offsetHeight : el.offsetWidth) : 1;
  };
  /** Towards the edge it came from is positive. */
  const sign = () => (below ? 1 : (side === "end") !== isRtl(dialog.ref.current) ? 1 : -1);
  const at = () => (spring.current ??= new Glide(() => {
    const [element, whole, to] = [dialog.ref.current, size(), sign()];
    return [
      { element, at: (v) => ({ transform: below ? `translate3d(0,${v}px,0)` : `translate3d(${v * to}px,0,0)` }) },
      { element, pseudo: "::backdrop", at: (v) => ({ opacity: Math.max(0, Math.min(1, 1 - v / whole)) }) },
    ];
  }));
  /** Distances it can rest at, the most open first. */
  const rests = () => (stops?.length ? stops.map((s) => size() * (1 - s)).sort((a, b) => a - b) : [0]);

  const dialog = useDialog({
    open,
    onClose,
    enter: () => {
      const s = at();
      if (!s.moving && s.value === 0) s.set(size() + 24);
      place.current = rests().length - 1;
      s.to(rests().at(-1)!, { duration: 0.36 });
    },
    leave: (_, close) => {
      place.current = -1;
      at().to(size() + 24, {
        duration: 0.3,
        done: () => {
          close();
          at().clear();
        },
      });
    },
  });

  const move = (distance: number) => {
    place.current = -1;
    const value = start.current + distance;
    // Past fully open it gives way a little and comes back.
    at().set(value < 0 ? rubberBand(value, size()) : value);
  };
  const release = (velocity: number, cancelled: boolean) => {
    const s = at();
    const end = s.value + project(velocity);
    const places = rests();
    const closing = places.at(-1)! + (size() - places.at(-1)!) / 2;
    if (!cancelled && end > closing) {
      s.to(size() + 24, { velocity, duration: 0.3 });
      onClose();
      return;
    }
    const target = places.reduce((best, p) => (Math.abs(p - end) < Math.abs(best - end) ? p : best));
    place.current = places.indexOf(target);
    s.to(target, { velocity, duration: 0.34, bounce: Math.abs(velocity) > 400 ? 0.18 : 0 });
  };
  const handle = useDrag({
    onStart: (e) => {
      if (e.target instanceof Element && e.target.closest("button,a,input")) return false;
      at().stop();
      start.current = at().value;
      return true;
    },
    onMove: ({ dx, dy }) => move(below ? dy : dx * sign()),
    onEnd: ({ vx, vy, cancelled }) => release(below ? vy : vx * sign(), cancelled),
  });

  // Inside the content the finger scrolls first. Pulling down from the top of it moves the sheet instead.
  const live = useLatest(() => ({ move, release }));
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || !below) return undefined;
    let from: { x: number; y: number; mode: "ask" | "scroll" | "sheet" } | null = null;
    let speed = new Speed();
    let caught = false;
    const began = (e: TouchEvent) => {
      const [t] = e.touches;
      from = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, mode: "ask" } : null;
      speed = new Speed();
      // Still on its way: it stops under the finger, wherever the finger is.
      caught = at().moving && e.touches.length === 1;
      if (caught) at().stop();
    };
    const moved = (e: TouchEvent) => {
      const [t] = e.touches;
      if (!from || !t || from.mode === "scroll") return;
      const dy = t.clientY - from.y;
      if (from.mode === "ask") {
        if (Math.abs(dy) < 3 && Math.abs(t.clientX - from.x) < 3) return;
        const scrolls = el.scrollHeight > el.clientHeight + 1;
        const inField = e.target instanceof Element && e.target.closest("input[type=range],textarea") !== null;
        const canPull = caught || !inField && Math.abs(dy) > Math.abs(t.clientX - from.x) && (dy > 0 ? el.scrollTop <= 0 : !scrolls || at().value > 1);
        from.mode = canPull && e.cancelable ? "sheet" : "scroll";
        if (from.mode === "scroll") return;
        at().stop();
        // The few pixels it took to see what the finger wants are not made up for, or the sheet would jump. No more than
        // those: on a busy phone the first move can be a long one, and the sheet would stay behind the finger.
        start.current = at().value - (caught ? 0 : Math.sign(dy) * Math.min(3, Math.abs(dy)));
      }
      e.preventDefault();
      speed.add(t.clientY, e.timeStamp);
      live().move(dy);
    };
    const ended = (e: TouchEvent) => {
      if (from?.mode === "sheet") live().release(speed.get(e.timeStamp), e.type === "touchcancel");
      else if (caught && !e.touches.length) live().release(0, true);
      caught = false;
      from = null;
    };
    el.addEventListener("touchstart", began, { passive: true });
    el.addEventListener("touchmove", moved, { passive: false });
    el.addEventListener("touchend", ended);
    el.addEventListener("touchcancel", ended);
    return () => {
      el.removeEventListener("touchstart", began);
      el.removeEventListener("touchmove", moved);
      el.removeEventListener("touchend", ended);
      el.removeEventListener("touchcancel", ended);
    };
  }, [below, dialog.mounted, live]);
  // A phone that is turned round, or content that grows: the same place, at the new size.
  const resized = useLatest(() => {
    const to = rests()[place.current];
    if (to !== undefined && !at().moving && Math.abs(at().value - to) > 0.5) at().set(to);
  });
  useLayoutEffect(() => {
    const el = dialog.ref.current;
    if (!el) return undefined;
    const sizes = new ResizeObserver(resized);
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [dialog.mounted, dialog.ref, resized]);
  useLayoutEffect(() => () => spring.current?.clear(), []);

  return { ...dialog, handleProps: { onPointerDown: handle.onPointerDown }, bodyProps: { ref: body } };
}
