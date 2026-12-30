import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, needsPortalRoot, ScrollView, useDrag, View, watchForeground } from "#platform";
import { closeToast, durationOf, removeToast, useToasts, type Toast } from "../logic/toast";
import { baseStyle } from "../style";
import { InterruptibleMotionValue } from "../native";
import { Pressable } from "./pressable";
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
  const open = all.filter(t => t.open);
  const [expanded, expand] = useState(false);
  const [sizes, resize] = useState<Record<string, number>>({});
  const stack = !needsPortalRoot && open.length > 3 && !expanded;
  const visible = expanded ? open : open.slice(-Math.max(1, Math.min(3, Math.floor(limit) || 3)));
  const previous = useRef(new Set<string>());
  const drawn = all.filter(t => visible.includes(t) || !t.open && previous.current.has(t.id));
  const measure = useCallback((id: string, height: number) => {
    resize(old => old[id] === height ? old : { ...old, [id]: height });
  }, []);
  const announced = useRef(new WeakSet<Toast>());
  const [foreground, active] = useState(true);
  const [held, hold] = useState<string | null>(null);
  useLayoutEffect(() => watchForeground(active), []);
  useLayoutEffect(() => {
    if (open.length <= 3) expand(false);
    previous.current = new Set(drawn.map(t => t.id));
    for (const t of all) if (!t.open && !previous.current.has(t.id)) removeToast(t.id);
    resize(old => Object.keys(old).some(id => !previous.current.has(id))
      ? Object.fromEntries(Object.entries(old).filter(([id]) => previous.current.has(id))) : old);
    for (const t of visible) {
      if (announced.current.has(t)) continue;
      announced.current.add(t);
      const message = words(t);
      if (message) AccessibilityInfo.announceForAccessibility(message);
    }
  }, [all, limit, expanded]);
  const stop = useCallback((id: string, down: boolean) => {
    hold(current => down ? id : current === id ? null : current);
  }, []);
  const positions = new Map<string, number>();
  let total = 0;
  for (const t of [...visible].reverse()) {
    positions.set(t.id, total);
    total += (sizes[t.id] ?? 0) + 8;
  }
  const cards = <View pointerEvents="box-none" style={{ height: Math.max(0, total - 8) }}>
    {drawn.map(t => {
      const depth = stack ? Math.max(0, visible.length - 1 - visible.indexOf(t)) : 0;
      const shift = (sizes[visible.at(-1)?.id ?? ""] ?? 0) - (sizes[t.id] ?? 0);
      return <Notice key={t.id} item={t} top={place === "top"} hold={stop} measure={measure}
        distance={depth ? shift + depth * 8 : positions.get(t.id)} depth={depth} />;
    })}
    {stack && <Pressable accessibilityLabel="Show all notifications" onClick={() => expand(true)}
      style={{ position: "absolute", left: 0, right: 0, [place]: 0, height: (sizes[visible.at(-1)!.id] ?? 44) + 16 }} />}
  </View>;
  const notices = useNotices(drawn.length ? <View accessibilityLabel={label} pointerEvents="box-none"
    style={[paint(env, 0, pile), { left: safe.left + 12, right: safe.right + 12, [place]: safe[place] + 12 }]}>
    {expanded ? <ScrollView style={{ maxHeight: env.height - safe.top - safe.bottom - 24 }}>{cards}</ScrollView> : cards}
  </View> : null);
  return <>
    {open.map(t => <Clock key={t.id} item={t} paused={!foreground || held === t.id || !visible.includes(t) || stack && t !== visible.at(-1)} />)}
    {notices}
  </>;
}

// Keep clocks outside the moving surface so opening a dialog never restarts them.
function Clock({ item, paused }: { item: Toast; paused: boolean }) {
  const left = useRef(durationOf(item));
  useLayoutEffect(() => { left.current = durationOf(item); }, [item]);
  useLayoutEffect(() => {
    if (item.kind === "error" || paused || !Number.isFinite(left.current)) return;
    const start = Date.now();
    const timer = setTimeout(() => closeToast(item.id), Math.max(0, left.current));
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - start;
    };
  }, [item, paused]);
  return null;
}

function Notice({ item, top, hold, measure, distance, depth }: {
  measure: (id: string, height: number) => void; distance: number | undefined; depth: number; item: Toast; top: boolean; hold: (id: string, down: boolean) => void }) {
  const env = useKit();
  const [offset, move] = useState(0);
  const direction = top ? -1 : 1;
  const [fade] = useState(() => new InterruptibleMotionValue(0));
  const [position] = useState(() => new InterruptibleMotionValue(-direction * (distance ?? 0)));
  const [scale] = useState(() => new InterruptibleMotionValue(1 - depth * 0.05));
  useLayoutEffect(() => {
    fade.to(item.open ? 1 : 0, {
      transition: env.reducedMotion ? "opacity 120ms" : { duration: item.open ? 0.26 : 0.18, bounce: 0 },
      reducedMotion: needsPortalRoot,
      onComplete: finished => { if (finished && !item.open) removeToast(item.id); },
    });
  }, [fade, item.open, item.id, env.reducedMotion]);
  useLayoutEffect(() => {
    if (distance === undefined) return;
    const options = { transition: { duration: 0.24, bounce: 0 }, reducedMotion: needsPortalRoot || env.reducedMotion };
    position.to(-direction * distance, options);
    scale.to(1 - depth * 0.05, options);
  }, [position, scale, direction, distance, depth, env.reducedMotion]);
  useLayoutEffect(() => () => { fade.set(0); position.set(0); scale.set(1); }, [fade, position, scale]);
  const alpha = fade.animated;
  const slide = "interpolate" in alpha && typeof alpha.interpolate === "function"
    ? alpha.interpolate({ inputRange: [0, 1], outputRange: [direction * 24, 0] }) : 0;
  const Surface = needsPortalRoot ? View : Animated.View;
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
  return <Surface pointerEvents={item.open && !depth ? "box-none" : "none"} aria-hidden={!item.open || !!depth}
    onLayout={e => measure(item.id, e.nativeEvent.layout.height)}
    style={{ position: "absolute", left: 0, right: 0, [top ? "top" : "bottom"]: needsPortalRoot || env.reducedMotion ? distance : 0,
      opacity: needsPortalRoot ? 1 : alpha, transform: needsPortalRoot || env.reducedMotion ? [] :
        [{ translateY: position.animated }, { translateY: slide }, { scale: scale.animated }] }}>
    <View {...drag} {...finger} role={error ? "alert" : "status"} accessibilityLabel={item.open ? words(item) : undefined}
    style={[paint(env, 0, card), !env.reducedMotion && { transform: [{ translateY: offset }] }]}>
    <View style={paint(env, 0, line)}>
      <View style={paint(env, 0, grows)}>
        <Text text="strong" tone={error ? "danger" : item.kind === "success" ? "success" : "ink"}>{item.title}</Text>
        {item.detail != null && <Text tone="secondary">{item.detail}</Text>}
      </View>
      <IconButton label="Dismiss" onClick={dismiss}><CrossIcon /></IconButton>
    </View>
    {item.action && <Button onClick={() => { dismiss(); item.action?.run(); }}>{item.action.label}</Button>}
  </View>
  </Surface>;
}
