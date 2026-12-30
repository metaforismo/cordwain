import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, useDrag, View, watchForeground } from "#platform";
import { closeToast, durationOf, removeToast, useToasts, type Toast } from "../logic/toast";
import { baseStyle } from "../style";
import { Button } from "./button";
import { IconButton } from "./icon-button";
import { CrossIcon } from "./icons";
import { paint, useKit } from "./kit";
import { grows } from "./look";
import { useNotices } from "./notices";
import { useSafeInsets } from "./safe-area";
import { Text } from "./text";

export { toast, closeToast, type ToastOptions, type Toast } from "../logic/toast";

export interface ToasterProps {
  /** Region name. */
  readonly label?: string;
  /** Visible count, between one and three. */
  readonly limit?: number;
  /** Screen edge to swipe towards. */
  readonly place?: "top" | "bottom";
}
const pile = baseStyle({ position: "absolute", gap: 8 });
const card = baseStyle({ bg: "overlay", border: "line-strong", r: "lg", shadow: "dialog", p: 12, gap: 8 });
const line = baseStyle({ flexDirection: "row", alignItems: "center", gap: 8 });

function words(t: Toast) {
  return [t.title, t.detail].filter(part => typeof part === "string" || typeof part === "number").join(". ");
}

export function Toaster({ label = "Notifications", limit = 3, place = "bottom" }: ToasterProps) {
  const env = useKit();
  const safe = useSafeInsets();
  const all = useToasts();
  const visible = all.filter(t => t.open).slice(-Math.max(1, Math.min(3, Math.floor(limit) || 3)));
  const announced = useRef(new WeakSet<Toast>());
  const [foreground, active] = useState(true);
  const [held, hold] = useState<string | null>(null);
  useLayoutEffect(() => watchForeground(active), []);
  useLayoutEffect(() => {
    for (const t of all) if (!t.open) removeToast(t.id);
    for (const t of visible) {
      if (announced.current.has(t)) continue;
      announced.current.add(t);
      const message = words(t);
      if (message) AccessibilityInfo.announceForAccessibility(message);
    }
  }, [all, limit]);
  const stop = useCallback((id: string, down: boolean) => {
    hold(current => down ? id : current === id ? null : current);
  }, []);
  const notices = useNotices(visible.length ? <View accessibilityLabel={label} pointerEvents="box-none"
    style={[paint(env, 0, pile), { left: safe.left + 12, right: safe.right + 12, [place]: safe[place] + 12 }]}>
    {visible.map(t => <Notice key={t.id} item={t} top={place === "top"} hold={stop} />)}
  </View> : null);
  return <>
    {visible.map(t => <Clock key={t.id} item={t} paused={!foreground || held === t.id} />)}
    {notices}
  </>;
}

// Keep clocks outside the moving surface so opening a dialog never restarts them.
function Clock({ item, paused }: { item: Toast; paused: boolean }) {
  const left = useRef(durationOf(item));
  useLayoutEffect(() => { left.current = durationOf(item); }, [item]);
  useLayoutEffect(() => {
    if (paused || !Number.isFinite(left.current)) return;
    const start = Date.now();
    const timer = setTimeout(() => closeToast(item.id), Math.max(0, left.current));
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - start;
    };
  }, [item, paused]);
  return null;
}

function Notice({ item, top, hold }: { item: Toast; top: boolean; hold: (id: string, down: boolean) => void }) {
  const env = useKit();
  const [offset, move] = useState(0);
  const direction = top ? -1 : 1;
  const down = () => hold(item.id, true);
  const up = () => hold(item.id, false);
  useLayoutEffect(() => up, [item.id, hold]);
  const dismiss = () => closeToast(item.id);
  const drag = useDrag({
    enabled: true, axis: "y", singleTouch: true, onStart: down,
    onMove: ({ dy }) => move(direction * Math.max(0, dy * direction)),
    onEnd({ dy, vy, cancelled }) {
      up();
      if (!cancelled && direction * (dy + vy * 140) > 56) dismiss();
      else move(0);
    },
  });
  const finger = { onTouchStart: down, onTouchEnd: up, onTouchCancel: up };
  const error = item.kind === "error";
  return <View {...drag} {...finger} role={error ? "alert" : "status"} accessibilityLabel={words(item)}
    style={[paint(env, 0, card), !env.reducedMotion && { transform: [{ translateY: offset }] }]}>
    <View style={paint(env, 0, line)}>
      <View style={paint(env, 0, grows)}>
        <Text text="strong" tone={error ? "danger" : item.kind === "success" ? "success" : "ink"}>{item.title}</Text>
        {item.detail != null && <Text tone="secondary">{item.detail}</Text>}
      </View>
      <IconButton label="Dismiss" onClick={dismiss}><CrossIcon /></IconButton>
    </View>
    {item.action && <Button onClick={() => { dismiss(); item.action?.run(); }}>{item.action.label}</Button>}
  </View>;
}
