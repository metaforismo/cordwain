import { project } from "../logic/sheet-math";
import { rubberBand } from "../logic/spring";

interface Hand {
  readonly stops: readonly number[];
  readonly origin: number;
  readonly limit: number;
  readonly height: number;
  readonly scroll: number;
  readonly active: boolean;
}

type Event = { type: "move"; dy: number } | { type: "release"; velocity: number } | { type: "cancel" | "second" };

/** Heights are in ascending order. The finger travels through sheet and list on one axis. */
export function begin(stops: readonly number[], height: number, scroll: number, limit: number): Hand {
  return { stops, height, scroll, limit, origin: height + scroll, active: true };
}

export function next(hand: Hand, event: Event): Hand {
  if (!hand.active) return hand;
  const max = hand.stops.at(-1) ?? hand.height;
  if (event.type === "move") {
    const position = hand.origin - event.dy;
    const scroll = Math.max(0, Math.min(hand.limit, position - max));
    const raw = position - scroll;
    const edge = Math.max(0, Math.min(max, raw));
    return { ...hand, scroll, height: edge + rubberBand(raw - edge, Math.max(1, max)) };
  }

  const projected = hand.height - (event.type === "release" ? project(event.velocity) : 0);
  const first = hand.stops[0] ?? max;
  const nearest = hand.stops.reduce((best, at) =>
    Math.abs(at - projected) < Math.abs(best - projected) ? at : best, first);
  const dismiss = event.type === "release" && projected < first / 2;
  const height = hand.scroll > 0 ? max : dismiss ? 0 : nearest;
  return { ...hand, height, active: false };
}
