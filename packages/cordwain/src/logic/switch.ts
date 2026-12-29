import { useRef } from "react";
import { isRtl } from "./dom";
import { useDrag } from "./drag";

/**
 * A switch whose knob can be taken along: it follows the finger, and where it is let go, or how fast, decides.
 * A plain press is left to the checkbox underneath.
 */
export function useSwitchDrag({ checked, onChange, disabled = false }: { readonly checked: boolean; readonly onChange: (checked: boolean) => void; readonly disabled?: boolean }) {
  const knob = useRef<HTMLSpanElement>(null);
  const way = useRef({ room: 0, sign: 1, at: 0 });
  const drag = useDrag({
    threshold: 4,
    onStart: (e) => {
      const el = knob.current;
      if (disabled || !el?.parentElement) return false;
      const track = el.parentElement;
      const style = getComputedStyle(track);
      const room = track.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - el.offsetWidth;
      way.current = { room, sign: isRtl(el) ? -1 : 1, at: checked ? room : 0 };
      return true;
    },
    onMove: ({ dx }) => {
      const w = way.current;
      const at = Math.max(0, Math.min(w.room, (checked ? w.room : 0) + dx * w.sign));
      w.at = at;
      if (knob.current) {
        knob.current.style.transition = "none";
        knob.current.style.translate = `${at * w.sign}px`;
      }
    },
    onEnd: ({ vx, cancelled }) => {
      const w = way.current;
      if (knob.current) {
        knob.current.style.transition = "";
        knob.current.style.translate = "";
      }
      // The click that follows a drag would switch it once more.
      const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
      addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", stop, true), 0);
      const next = w.at + vx * w.sign * 0.08 > w.room / 2;
      if (!cancelled && next !== checked) onChange(next);
    },
  });
  return { knob, onPointerDown: drag.onPointerDown };
}
