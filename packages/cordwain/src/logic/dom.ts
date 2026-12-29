import { useEffect, useLayoutEffect, useRef, type CSSProperties, type Ref, type RefCallback } from "react";

export const isRtl = (element: Element | null): boolean => element !== null && getComputedStyle(element).direction === "rtl";
export const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const isMac = (): boolean => typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

/** The newest version of a function, under one name that never changes. For events only, not while rendering. */
export function useLatest<A extends readonly unknown[], R>(run: (...args: A) => R): (...args: A) => R {
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  return useRef((...args: A) => latest.current(...args)).current;
}

export function joinRefs<T>(...refs: readonly (Ref<T> | undefined)[]): RefCallback<T> {
  return (node) => {
    const undo = refs.map((ref) => {
      if (typeof ref === "function") return ref(node) ?? (() => void ref(null));
      if (ref) ref.current = node;
      return () => {
        if (ref) ref.current = null;
      };
    });
    return () => undo.forEach((u) => u());
  };
}

type Handler = (event: { defaultPrevented: boolean }) => void;
type Props = { readonly [name: string]: unknown };

/**
 * Two sets of props for one element. Both handlers run, the first set first, and the second is skipped once the event is prevented.
 * Class names, inline styles, refs and descriptions are joined. For the rest the second set wins.
 */
export function mergeProps<A extends object, B extends object>(a: A, b: B): A & B {
  const out: Record<string, unknown> = { ...(a as Props) };
  for (const [name, value] of Object.entries(b as Props)) {
    const before = out[name];
    if (value === undefined) continue;
    if (/^on[A-Z]/.test(name) && typeof before === "function" && typeof value === "function") {
      out[name] = (event: { defaultPrevented: boolean }) => {
        (before as Handler)(event);
        if (!event.defaultPrevented) (value as Handler)(event);
      };
    } else if (name === "ref" && before) out[name] = joinRefs(before as Ref<unknown>, value as Ref<unknown>);
    else if ((name === "className" || name === "aria-describedby") && before) out[name] = `${String(before)} ${String(value)}`;
    else if (name === "style" && before) out[name] = { ...(before as CSSProperties), ...(value as CSSProperties) };
    else out[name] = value;
  }
  return out as A & B;
}

/** Runs once everything that is moving on the element has come to rest. Returns a way to stop waiting. */
export function whenSettled(element: Element, done: () => void): () => void {
  let waiting = true;
  const moving = element.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
  void Promise.allSettled(moving.map((a) => a.finished)).then(() => {
    if (waiting) done();
  });
  return () => {
    waiting = false;
  };
}

/**
 * The first thing in a panel that should have the focus: what asks for it, then the first field, then anything.
 * Under a finger only what asks for it: a field would bring up the keyboard and cover what has just been opened.
 */
export function firstFocus(panel: HTMLElement): HTMLElement | null {
  const asks = panel.querySelector<HTMLElement>("[data-autofocus],[autofocus]");
  if (asks || matchMedia("(pointer: coarse)").matches) return asks;
  const usable = [...panel.querySelectorAll<HTMLElement>('input:not([type="hidden"]),select,textarea,button,a[href],[tabindex]:not([tabindex="-1"]),[contenteditable="true"]')]
    .filter((el) => !el.matches(":disabled") && el.checkVisibility());
  return usable.find((el) => el.matches("input,select,textarea,[role=combobox]")) ?? usable.find((el) => !el.matches("[data-close]")) ?? null;
}

/** Subscribes while mounted, always with the newest handler. */
export function useEvent<K extends keyof WindowEventMap>(name: K, handler: (event: WindowEventMap[K]) => void, active = true, options?: AddEventListenerOptions): void {
  const latest = useLatest(handler);
  useEffect(() => {
    if (!active) return undefined;
    window.addEventListener(name, latest, options);
    return () => window.removeEventListener(name, latest, options);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options are written in place and never change.
  }, [name, active, latest]);
}
