import { useEffect, useLayoutEffect, useRef } from "react";
import { baseStyle } from "../style";
import { useEvent, useLatest, whenSettled } from "../logic/dom";
import { useDrag } from "../logic/drag";
import { onModals, topModal } from "../logic/modals";
import { Spring } from "../logic/spring";
import { closeToast, durationOf, removeToast, useToasts, type Toast } from "../logic/toast";
import { Button } from "./button";
import { IconButton } from "./icon-button";
import { CheckIcon, CrossIcon, InfoIcon, StopIcon, WarnIcon } from "./icons";
import { hidden } from "./look";

const ICONS = { info: InfoIcon, success: CheckIcon, warning: WarnIcon, error: StopIcon };
const WORDS = { info: "", success: "Done: ", warning: "Warning: ", error: "Error: " };

export interface ToasterProps {
  readonly label?: string;
  /** How many show at once. Older ones wait behind. */
  readonly limit?: number;
}

/** Where toasts appear. One for the whole app. F6 goes to them. */
export function Toaster({ label = "Notifications", limit = 3 }: ToasterProps) {
  const toasts = useToasts();
  const home = useRef<HTMLElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const shown = toasts.slice(-limit);
  const count = toasts.length;
  const newest = toasts.at(-1)?.id;
  useLayoutEffect(() => {
    const el = region.current;
    if (!el || !count) return;
    // Shown again for each new one, so that it lies above whatever opened since.
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, [count, newest]);
  useLayoutEffect(() => {
    const el = region.current;
    if (!el) return undefined;
    // Outside an open dialog nothing can be pressed or read out, so the toasts move into it, and back before it goes.
    const move = (top: HTMLElement | null) => {
      const to = top ?? home.current;
      if (!to || el.parentNode === to) return;
      const shown = el.matches(":popover-open");
      to.append(el);
      if (shown) el.showPopover();
    };
    move(topModal());
    const stop = onModals(move);
    return () => {
      stop();
      move(null);
    };
  }, []);
  useEvent("keydown", (e) => {
    if (e.key !== "F6" || e.defaultPrevented) return;
    const target = region.current?.querySelector<HTMLElement>("button");
    if (!target) return;
    e.preventDefault();
    target.focus();
  }, count > 0);

  const waiting = useRef(false);
  /** The clocks stop while someone reads: under the pointer, with the focus inside, or in another tab. */
  const pause = (on: boolean) => {
    waiting.current = on;
  };
  return (
    <section ref={home} aria-label={label}>
      <div
        ref={region}
        popover="manual"
        role="status"
        aria-label={label}
        aria-live="polite"
        aria-atomic="false"
        onPointerEnter={() => pause(true)}
        onPointerLeave={() => pause(false)}
        onFocus={() => pause(true)}
        onBlur={() => pause(false)}
        {...baseStyle({ display: { default: "none", open: "flex" }, flexDirection: "column", gap: 8, position: "fixed", inset: "auto", start: 16, bottom: "calc(16px + env(safe-area-inset-bottom, 0px))", m: 0, p: 0, border: 0, bg: "transparent", overflow: "visible", w: "min(360px, calc(100vw - 32px))", pointerEvents: "none", outline: "none" })}
      >
        {shown.map((t) => <ToastItem key={t.id} toast={t} paused={waiting} />)}
      </div>
    </section>
  );
}

function ToastItem({ toast: t, paused }: { readonly toast: Toast; readonly paused: { readonly current: boolean } }) {
  const el = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring>(null);
  const { id, open, version, kind = "info", title, detail, action } = t;
  const left = useRef(0);
  const total = durationOf(t);
  const close = useLatest(() => closeToast(id));
  useEffect(() => {
    left.current = total;
    if (!open || total === Infinity) return undefined;
    // Four looks a second are enough, and none while the tab is hidden.
    const step = 250;
    const timer = setInterval(() => {
      if (paused.current || document.hidden) return;
      left.current -= step;
      if (left.current <= 0) close();
    }, step);
    return () => clearInterval(timer);
  }, [open, total, version, paused, close]);
  useLayoutEffect(() => {
    if (open || !el.current) return undefined;
    void el.current.offsetWidth;
    return whenSettled(el.current, () => removeToast(id));
  }, [open, id]);

  const at = () => (spring.current ??= new Spring(0, (x) => {
    if (!el.current) return;
    el.current.style.transform = x ? `translateX(${x}px)` : "";
    el.current.style.setProperty("--fade", String(Math.max(0, 1 - Math.abs(x) / 240)));
  }));
  const drag = useDrag({
    threshold: 6,
    onStart: (e) => !(e.target instanceof Element && e.target.closest("button")),
    onMove: ({ dx }) => at().set(dx),
    onEnd: ({ dx, vx, cancelled }) => {
      if (!cancelled && Math.abs(dx + vx * 0.12) > 110) {
        at().to(Math.sign(dx) * 420, { velocity: vx, done: close });
      } else at().to(0, { velocity: vx, damping: 0.8 });
    },
  });
  const Icon = ICONS[kind];
  const act = action && <Button size="sm" {...baseStyle(detail ? { mt: 8 } : { my: 3 })} onClick={() => { close(); action.run(); }}>{action.label}</Button>;
  return (
    <div
      ref={el}
      data-open={open || undefined}
      onPointerDown={drag.onPointerDown}
      {...baseStyle({
        display: "flex", alignItems: "flex-start", gap: 10, ps: 14, pe: 8, py: 8, pointerEvents: open ? "auto" : "none", touchAction: "pan-y", userSelect: "none",
        bg: "overlay", color: "ink", text: "body", border: kind === "error" ? "danger" : "line-strong", r: "lg", shadow: "float",
        opacity: { default: 0, open: { default: "var(--fade, 1)", enter: 0 } }, translate: { default: "0 4px", open: { default: "0 0", enter: "0 12px" } },
        transition: "opacity, translate", duration: { default: "fast", open: "base" }, ease: "out",
      })}
    >
      <span {...baseStyle({ display: "grid", h: "$text-body-line", placeItems: "center", my: 7, color: kind === "error" ? "danger" : kind === "warning" ? "warning" : kind === "success" ? "success" : "ink-secondary" })}><Icon /></span>
      <div {...baseStyle({ grow: 1, minW: 0, py: 7, overflowWrap: "anywhere" })}>
        {WORDS[kind] && <span {...hidden}>{WORDS[kind]}</span>}
        <div {...baseStyle({ fontWeight: detail ? 600 : undefined })}>{title}</div>
        {detail && <div {...baseStyle({ color: "ink-secondary" })}>{detail}</div>}
        {detail && act}
      </div>
      {!detail && act}
      <IconButton label="Dismiss" tooltip={false} onClick={close}><CrossIcon size={14} /></IconButton>
    </div>
  );
}
