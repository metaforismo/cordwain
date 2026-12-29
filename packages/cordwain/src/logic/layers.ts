import { useLayoutEffect } from "react";
import { useLatest } from "./dom";

export type CloseReason = "escape" | "outside" | "focus" | "select" | "blur";

interface Layer {
  readonly close: (reason: CloseReason) => void;
  /** Whether a place on the page belongs to this layer: the panel itself, and what opened it. */
  readonly contains: (node: Node) => boolean;
  /**
   * What a press outside does. swallow: closes, and nothing else happens, as with a native menu.
   * through: closes, and the press does its work. keep: stays, as a modal dialog that handles its own backdrop.
   */
  readonly outside: "swallow" | "through" | "keep";
  /** Goes away with Escape without using it up, as a tooltip does. */
  readonly passive?: boolean;
}

/** While something is being dragged, Escape is for the drag. */
export const activity = { drags: 0 };

/** Everything open, the newest last. Escape and presses outside go to the newest first. */
const stack: Layer[] = [];
const topmost = (): Layer | undefined => [...stack].reverse().find((layer) => !layer.passive);

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented || activity.drags) return;
  for (const layer of [...stack].reverse()) if (layer.passive) layer.close("escape");
  const top = topmost();
  const target = event.target;
  if (!top) return;
  // A field with something half typed takes the first Escape for itself.
  if (target instanceof Element && target.closest("[data-takes-escape]") && top.contains(target)) return;
  event.preventDefault();
  event.stopPropagation();
  top.close("escape");
}

function swallowClick(): void {
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  addEventListener("click", stop, { capture: true, once: true });
  // The click may never come, after a drag for example. The next press is a new one.
  addEventListener("pointerup", () => setTimeout(() => removeEventListener("click", stop, true), 0), { capture: true, once: true });
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target;
  if (!(target instanceof Node)) return;
  for (const layer of [...stack].reverse()) {
    if (layer.outside === "keep" || layer.contains(target)) return;
    if (layer.outside === "swallow") {
      swallowClick();
      layer.close("outside");
      return;
    }
    layer.close("outside");
  }
}

/** Focus that leaves by Tab closes what it left. */
function onFocusIn(event: FocusEvent): void {
  const target = event.target;
  if (!(target instanceof Node) || target === document.body) return;
  for (const layer of [...stack].reverse()) {
    if (layer.outside !== "through" || layer.contains(target)) return;
    layer.close("focus");
  }
}

/** A press inside a frame is not seen here, but it takes the focus. */
function onBlur(): void {
  if (document.activeElement instanceof HTMLIFrameElement) for (const layer of [...stack].reverse()) if (layer.outside !== "keep") layer.close("blur");
}

function listen(on: boolean): void {
  const change = on ? addEventListener : removeEventListener;
  change("keydown", onKeyDown as EventListener, true);
  change("pointerdown", onPointerDown as EventListener, true);
  change("focusin", onFocusIn as EventListener, true);
  change("blur", onBlur);
}

/** Puts a panel on the stack for as long as it is open. */
export function useLayer(open: boolean, layer: Layer): void {
  const close = useLatest(layer.close);
  const contains = useLatest(layer.contains);
  const { outside, passive = false } = layer;
  useLayoutEffect(() => {
    if (!open) return undefined;
    const entry: Layer = { close, contains, outside, passive };
    if (stack.push(entry) === 1) listen(true);
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      if (!stack.length) listen(false);
    };
  }, [open, outside, passive, close, contains]);
}

/** For a request to close that is not a key, such as the back gesture of a phone. */
export const closeTop = (): void => topmost()?.close("escape");
