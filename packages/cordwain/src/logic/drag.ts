import { useRef, type PointerEvent } from "react";
import { useLatest } from "./dom";
import { activity } from "./layers";
import { Speed } from "./spring";

export interface DragMove {
  /** Distance from the start, in pixels. */
  readonly dx: number;
  readonly dy: number;
  /** Distance since the last move. */
  readonly stepX: number;
  readonly stepY: number;
  readonly event: globalThis.PointerEvent;
}
export interface DragOptions {
  /** False refuses the press. */
  readonly onStart?: (event: PointerEvent<HTMLElement>) => boolean | void;
  readonly onMove: (move: DragMove) => void;
  /** Speed is in pixels per second. `cancelled` when Escape or the system ended it. */
  readonly onEnd: (end: { readonly vx: number; readonly vy: number; readonly cancelled: boolean; readonly dx: number; readonly dy: number }) => void;
  /** A press that never went further than this is a click, and ends in `onTap`. */
  readonly threshold?: number;
  readonly onTap?: (event: globalThis.PointerEvent) => void;
  /** Leaves the press to what is inside until the threshold is passed, so that buttons in it can still be pressed. */
  readonly late?: boolean;
}

/** Follows one finger or the mouse from press to release, wherever it goes. Escape takes it back. */
export function useDrag(options: DragOptions) {
  const live = useRef<(() => void) | null>(null);
  const now = useLatest(() => options);
  return {
    dragging: () => live.current !== null,
    onPointerDown(down: PointerEvent<HTMLElement>) {
      if (down.button !== 0 || !down.isPrimary || live.current) return;
      if (now().onStart?.(down) === false) return;
      const el = down.currentTarget;
      const { pointerId, clientX: x0, clientY: y0 } = down;
      const { threshold = 0, late = false } = options;
      const [speedX, speedY] = [new Speed(), new Speed()];
      let [x, y] = [x0, y0];
      let moved = threshold === 0;
      if (!late) el.setPointerCapture(pointerId);

      const move = (e: globalThis.PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < threshold) return;
        if (late && !moved) el.setPointerCapture(pointerId);
        moved = true;
        speedX.add(e.clientX, e.timeStamp);
        speedY.add(e.clientY, e.timeStamp);
        const step = { dx: e.clientX - x0, dy: e.clientY - y0, stepX: e.clientX - x, stepY: e.clientY - y, event: e };
        [x, y] = [e.clientX, e.clientY];
        now().onMove(step);
      };
      const finish = (cancelled: boolean, e?: globalThis.PointerEvent) => {
        if (!live.current) return;
        live.current();
        if (!moved) {
          if (!cancelled && e) now().onTap?.(e);
          return;
        }
        const at = e?.timeStamp ?? performance.now();
        now().onEnd({ vx: speedX.get(at), vy: speedY.get(at), cancelled, dx: x - x0, dy: y - y0 });
      };
      const up = (e: globalThis.PointerEvent) => e.pointerId === pointerId && finish(false, e);
      // A finger is held by what it touched first. Taking it from there is not losing it.
      const lost = (e: globalThis.PointerEvent) => e.pointerId === pointerId && (e.type !== "lostpointercapture" || e.target === el) && finish(true);
      const key = (e: globalThis.KeyboardEvent) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        finish(true);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", lost);
      el.addEventListener("lostpointercapture", lost);
      addEventListener("keydown", key, true);
      activity.drags++;
      live.current = () => {
        activity.drags--;
        live.current = null;
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", lost);
        el.removeEventListener("lostpointercapture", lost);
        removeEventListener("keydown", key, true);
        if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
      };
    },
  };
}
