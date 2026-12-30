import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Animated, needsPortalRoot, ScrollView, useDrag, useKeyboardHeight, View } from "#platform";
import { DEP_SIZE, nativeEnvStore } from "../native";
import { Spring } from "../logic/spring";
import { baseStyle } from "../style";
import { Button } from "./button";
import type { MenuItem } from "../logic/menu";
import { Heading } from "./heading";
import type { HostHandle, StyleInput } from "./host";
import { IconButton } from "./icon-button";
import { CrossIcon } from "./icons";
import { KeyboardContext, PanelFields } from "./input-context";
import { kitError, paint, useKit } from "./kit";
import { grows, line } from "./look";
import { useOverlay } from "./overlay";
import { useSafeInsets } from "./safe-area";
import { begin, next } from "./sheet-hand";
import { Pressable } from "./pressable";
import { Text } from "./text";

export interface SheetProps {
  /** Show the sheet. */
  readonly open: boolean;
  /** A request to hide it. */
  readonly onClose: () => void;
  /** First heading read on entry. */
  readonly title: string;
  /** Explanation before the content. */
  readonly description?: ReactNode;
  /** Scrollable content. */
  readonly children?: ReactNode;
  /** Actions after the content. */
  readonly footer?: ReactNode;
  /** The edge it comes from. */
  readonly side?: "bottom" | "start" | "end";
  /** Fractions of the available height, points above one, or the measured content. */
  readonly stops?: readonly (number | "fit")[];
  /** Width in points for a side sheet. */
  readonly width?: number;
  /** Controlled stop index in the supplied array. */
  readonly at?: number;
  /** The index requested on release. */
  readonly onAt?: (index: number) => void;
  /** Block the screen underneath. */
  readonly modal?: boolean;
  /** Shrink the containing sheet while this one is open. */
  readonly scaleBehind?: boolean;
  /** Native overrides for the surface. */
  readonly style?: StyleInput;
}

const scrim = baseStyle({ bg: "scrim" });
const surface = baseStyle({ position: "absolute", bg: "overlay", outline: "1px line-strong", outlineOffset: -1, shadow: "dialog", overflow: "hidden" });
const rounded = baseStyle({ r: "xl" });
const lower = baseStyle({ r: "20px 20px 0 0" });
const grip = baseStyle({ alignSelf: "center", w: 36, h: 5, r: "full", mt: 8, mb: 4, bg: "line-control" });
const head = baseStyle({ ps: 24, pe: 14, gap: 12, py: 6 });
const body = baseStyle({ px: 24, pb: 24, pt: 4, gap: 16 });
const actions = baseStyle({ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, px: 24, pt: 14, pb: 18, borderT: "line" });
const actionHead = baseStyle({ bg: "overlay", r: "18px 18px 0 0", p: 16, gap: 4 });
const actionBody = baseStyle({ bg: "overlay", r: "0 0 18px 18px", overflow: "hidden" });
const actionCancel = baseStyle({ bg: "overlay", r: "lg", overflow: "hidden" });
const actionRow = baseStyle({ justifyContent: "center", alignItems: "center", px: 16, py: 8, borderT: "line" });
const actionPressed = baseStyle({ bg: "control" });
const behind = { transform: [{ scale: 0.96 }] };
export const RevealRow = createContext<((y: number) => void) | null>(null);
const Parent = createContext<((delta: number) => void) | null>(null);
const watchSize = (notify: () => void) => nativeEnvStore.subscribeMask(DEP_SIZE, notify);
const size = () => nativeEnvStore.signatureFor(DEP_SIZE);
const words = (node: ReactNode, secondary = false) => typeof node === "string" || typeof node === "number"
  ? <Text tone={secondary ? "secondary" : "ink"}>{node}</Text> : node;

export interface DialogProps extends Pick<SheetProps, "open" | "onClose" | "title" | "description" | "children" | "footer" | "width" | "style"> {
  /** Force a presentation on narrow screens. */
  readonly narrow?: "sheet" | "window";
  /** Allow tapping outside or pressing Close. */
  readonly dismissable?: boolean;
  /** Announce an urgent question. */
  readonly alert?: boolean;
}

export function Sheet(props: SheetProps) {
  return <Panel {...props} />;
}

export function Dialog(props: DialogProps) {
  return <Panel {...props} dialog width={props.width ?? 480} />;
}

export function ListPanel(props: SheetProps & { search?: ReactNode; groups: number[] }) {
  return <Panel {...props} />;
}

function Panel({ search, groups, dialog = false, narrow, dismissable = true, alert = false, safeFocus, action = false, open, onClose, title, description, children, footer, side = "bottom", width = 360,
  stops, at, onAt, modal = true, scaleBehind = true, style }: SheetProps & DialogProps & {
    search?: ReactNode; groups?: number[]; dialog?: boolean; action?: boolean; safeFocus?: React.RefObject<HostHandle | null>;
  }) {
  useSyncExternalStore(watchSize, size, size);
  const env = useKit();
  const layer = useOverlay({ open, onClose, modal, dismissable: modal && dismissable, escape: alert || dismissable, initialFocus: safeFocus, duration: dialog || action ? 0.22 : undefined });
  const safe = useSafeInsets();
  const keyboard = useKeyboardHeight();
  const parent = useContext(Parent);
  const [depth, setDepth] = useState(0);
  const change = useCallback((delta: number) => setDepth(n => n + delta), []);
  useLayoutEffect(() => {
    if (!parent || !layer.mounted || !scaleBehind) return;
    parent(1);
    return () => parent(-1);
  }, [layer.mounted, parent, scaleBehind]);

  const [fields, count] = useState(0);
  const register = useCallback((delta: number) => count(n => n + delta), []);
  const below = side === "bottom";
  const [initial, measure] = useState(0);
  const [headerHeight, sizeHeader] = useState(0);
  const [footerHeight, sizeFooter] = useState(0);
  const [bodyHeight, sizeBody] = useState(0);
  const fixed = headerHeight + (footer == null ? 0 : footerHeight);
  const measured = headerHeight > 0 && (footer == null || footerHeight > 0);
  // Measure the parts separately so pinning them never changes a fit stop.
  const content = measured && bodyHeight ? fixed + bodyHeight : initial;
  const windowed = dialog && (env.width >= 640 || narrow === "window" ||
    (!narrow && !fields && content <= env.height / 2));
  const middle = windowed || below && Math.min(env.width, env.height) >= 640;
  const pad = keyboard || middle ? 0 : safe.bottom;
  const available = Math.max(1, env.height - keyboard - safe.top);
  const ceiling = Math.max(1, Math.min(available - (windowed ? safe.bottom + 32 : 0), env.height * 0.92));
  const span = Math.max(1, env.width - safe.left - safe.right);
  const wide = windowed ? Math.max(1, Math.min(width, span - 24)) : below ? Math.min(640, span) : Math.max(1, Math.min(width, span - 40));
  const [index, select] = useState(0);
  const places = stops?.length ? stops : ["fit"] as const;
  if (places.some(n => n !== "fit" && (!Number.isFinite(n) || n <= 0)) ||
      (at !== undefined && (!Number.isInteger(at) || at < 0 || at >= places.length)) || !Number.isFinite(width) || width <= 0)
    throw kitError("CWK010", "Sheet needs positive stops and width. Choose an at index in stops.");
  const ready = !below || !places.includes("fit") || content > 0;
  const heights = below ? places.map(n => Math.min(ceiling, n === "fit" ? content + pad : n <= 1 ? ceiling * n : n)) : [wide];
  const sorted = [...heights].sort((a,b) => a - b);
  const max = sorted.at(-1)!;
  const current = below ? at ?? Math.min(index, heights.length - 1) : 0;
  const target = heights[current]!;
  const sign = (side === "end") !== env.rtl ? 1 : -1;
  const pinned = measured && (groups ? fixed < target : fixed <= (below ? target : available) / 2);
  const scroll = useRef<HostHandle>(null);
  const offset = useRef(0);
  const [viewport, resize] = useState(0);
  const [weltOffset, shift] = useState(0);
  const hand = useRef<ReturnType<typeof begin> | null>(null);
  const [dragging, hold] = useState(false);
  const [extent, draw] = useState(0);
  const [spring] = useState(() => new Spring(0, draw));
  const instant = windowed || env.reducedMotion || typeof requestAnimationFrame !== "function";
  useLayoutEffect(() => {
    if (!layer.mounted) {
      measure(0);
      sizeHeader(0);
      sizeFooter(0);
      sizeBody(0);
      select(0);
      offset.current = 0;
      shift(0);
    }
    if (!open) {
      hand.current = null;
      hold(false);
    }
    if (open && dragging) return;
    const goal = (open || env.reducedMotion && layer.mounted) && ready ? target : 0;
    if (instant) {
      if (spring.moving) spring.stop();
      spring.value = goal;
      draw(goal);
    } else spring.to(goal, { duration: open ? 0.32 : 0.18 });
  }, [spring, instant, open, ready, layer.mounted, dragging, target]);
  useLayoutEffect(() => () => { if (spring.moving) spring.stop(); }, [spring]);

  function scrollTo(y: number) {
    offset.current = y;
    if (needsPortalRoot) shift(y);
    else scroll.current?.scrollTo?.({ y, animated: false });
  }
  const [selectedY, revealRow] = useState<number>();
  useLayoutEffect(() => {
    if (!layer.mounted) revealRow(undefined);
    else if (selectedY !== undefined) scrollTo(Math.max(0, selectedY - (viewport || target) / 2));
  }, [selectedY, pinned, target, layer.mounted]);
  const [field, focus] = useState<HostHandle | null>(null);
  const reveal = useCallback((node: HostHandle | null, layout = false) => {
    if (!layout) focus(node);
  }, []);
  useLayoutEffect(() => {
    if (!keyboard || !field || !open) return;
    let live = true;
    field.measureInWindow?.((_, y, __, h) => {
      const covered = y + h + 12 - (env.height - keyboard - pad - (pinned && footer != null ? footerHeight : 0));
      if (live && covered > 0) scrollTo(offset.current + covered);
    });
    return () => { live = false; };
  }, [field, keyboard, open, env.height, viewport, pinned, pad, footer, footerHeight]);

  const drag = useDrag({
    enabled: ready && open && !windowed && dismissable, singleTouch: true, axis: below ? "y" : "x",
    onStart() {
      if (spring.moving) spring.stop();
      hand.current = begin(sorted, spring.value, below ? offset.current : 0, below ? Math.max(0, content + pad - max) : 0);
      hold(true);
    },
    onMove({ dx, dy }) {
      if (!hand.current) return;
      const moved = next(hand.current, { type: "move", dy: below ? dy : dx * sign });
      hand.current = moved;
      if (below && moved.scroll !== offset.current) scrollTo(moved.scroll);
      spring.value = moved.height;
      draw(moved.height);
    },
    onEnd({ vx, vy, cancelled }) {
      if (!hand.current) return;
      const released = next(hand.current, cancelled ? { type: "cancel" } : { type: "release", velocity: 1000 * (below ? vy : vx * sign) });
      hand.current = null;
      hold(false);
      if (!released.height) return layer.close();
      const chosen = heights.indexOf(released.height);
      if (chosen >= 0 && chosen !== current && !cancelled) {
        if (at === undefined) select(chosen);
        onAt?.(chosen);
      }
    },
  });
  const height = windowed && ready ? target : below ? Math.max(0, ready ? extent : ceiling) : available;
  const bottom = keyboard + (middle ? (available - height) / 2 : 0);
  const position = below ? { left: safe.left + (span - wide) / 2 } : { [side]: wide === extent ? 0 : extent - wide };
  const header = action ? <View style={paint(env, 0, actionHead)} onLayout={e => sizeHeader(e.nativeEvent.layout.height)}>
    <Text ref={layer.title} align="center" text="strong" tone="secondary">{title}</Text>
    {typeof description === "string" || typeof description === "number"
      ? <Text align="center" tone="secondary">{description}</Text> : description}
  </View> : <View onLayout={e => sizeHeader(e.nativeEvent.layout.height)}>
    {below && !windowed && <View style={paint(env, 0, grip)} />}
    <View style={[paint(env, 0, line, head), windowed && { paddingTop: 20, alignItems: "flex-start" }]}>
      <Heading ref={safeFocus ? undefined : layer.title} style={paint(env, 0, grows)}>{title}</Heading>
      {dismissable && !action && <IconButton label="Close" onClick={layer.close}
        // The sign stands beside the first line of the title: the button is 44 high, the line 26.
        style={windowed ? { marginTop: -9 * Math.max(1, env.fontScale) } : undefined}><CrossIcon /></IconButton>}
    </View>
    {search}
  </View>;
  const buttons = footer != null && <View onLayout={e => sizeFooter(e.nativeEvent.layout.height)}
    style={action ? { paddingTop: 8 } : paint(env, 0, actions)}>{words(footer)}</View>;
  const Surface = dialog && !needsPortalRoot ? Animated.View : View;
  const value = layer.progress.animated;
  const zoom = windowed && !env.reducedMotion && "interpolate" in value && typeof value.interpolate === "function"
    ? { transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] } : null;
  const enabled = !below || (!needsPortalRoot && !dragging && extent >= max);
  const scrolling = {
    ref: scroll, scrollEnabled: enabled, scrollEventThrottle: 16,
    onScroll: (e: import("./host").ScrollEvent) => { if (!hand.current) offset.current = Math.max(0, e.nativeEvent.contentOffset.y); },
  };
  const shiftList = needsPortalRoot && below ? { transform: [{ translateY: -weltOffset }] } : undefined;
  return layer.draw(
    <Parent.Provider value={change}>
      <Surface {...drag} role={alert ? "alertdialog" : "dialog"} accessibilityLabel={title} aria-hidden={!ready} pointerEvents={ready ? "auto" : "none"}
        style={[action ? { position: "absolute", paddingHorizontal: 12 } : paint(env, 0, surface, middle ? rounded : below && lower), style, position, zoom,
          { width: wide, height, bottom, paddingBottom: pad, opacity: ready ? 1 : 0 }, depth > 0 && !env.reducedMotion && behind]}>
        <PanelFields.Provider value={dialog ? register : null}><KeyboardContext.Provider value={reveal}>
          {/* Keep both scroll views mounted so the focused field never changes parents. */}
          <ScrollView {...(pinned ? { scrollEnabled: false } : scrolling)}
            onLayout={e => resize(e.nativeEvent.layout.height)} style={paint(env, 0, grows)} keyboardShouldPersistTaps="handled"
            onContentSizeChange={(_, h) => { if (!pinned) measure(h); }}>
            <View onLayout={needsPortalRoot && !pinned ? e => measure(e.nativeEvent.layout.height) : undefined}
              style={!pinned && shiftList}>
              {header}
              <RevealRow.Provider value={revealRow}>
              <ScrollView {...(groups && !needsPortalRoot ? { stickyHeaderIndices: groups, onContentSizeChange: (_: number, h: number) => sizeBody(h) } : {})} {...(pinned ? scrolling : { scrollEnabled: false })} keyboardShouldPersistTaps="handled"
                style={pinned ? { height: Math.max(0, height - pad - fixed) } : { flexGrow: 0, flexShrink: 0 }}>
                {groups && !needsPortalRoot ? children : <View onLayout={e => sizeBody(e.nativeEvent.layout.height)} style={[action ? paint(env, 0, actionBody) : !groups && paint(env, 0, body), pinned && shiftList]}>
                  {!action && words(description, true)}{words(children)}
                </View>}
              </ScrollView>
              </RevealRow.Provider>
              {buttons}
            </View>
          </ScrollView>
        </KeyboardContext.Provider></PanelFields.Provider>
      </Surface>
    </Parent.Provider>, modal ? paint(env, 0, scrim) : undefined);
}

export interface AlertDialogProps extends Pick<DialogProps, "open" | "onClose" | "title" | "style"> {
  /** Consequences of the choice. */
  readonly description: ReactNode;
  /** Verb on the final action. */
  readonly confirm: string;
  /** Safe action label. */
  readonly cancel?: string;
  /** Mark the final action as destructive. */
  readonly danger?: boolean;
  /** Close when this operation succeeds. */
  readonly onConfirm: () => Promise<unknown> | void;
  /** Explain a failed operation. */
  readonly failed?: (error: unknown) => string;
}

export function AlertDialog({ confirm, cancel = "Cancel", danger, onConfirm, failed, ...props }: AlertDialogProps) {
  const safe = useRef<HostHandle>(null);
  const [busy, setBusy] = useState(false);
  const [error, show] = useState<string | null>(null);
  const pending = useRef<object | null>(null);
  useLayoutEffect(() => {
    pending.current = null;
    setBusy(false);
    show(null);
    return () => { pending.current = null; };
  }, [props.open]);
  async function run() {
    if (pending.current) return;
    const request = {};
    pending.current = request;
    setBusy(true);
    show(null);
    try {
      await onConfirm();
      if (pending.current === request) props.onClose();
    } catch (reason) {
      if (pending.current === request) show(failed?.(reason) ?? "That did not work. Nothing has changed.");
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return <Panel {...props} dialog alert safeFocus={safe} narrow="window" dismissable={false} width={420}
    onClose={() => { if (!pending.current) props.onClose(); }}
    footer={<>
      <Button ref={safe} disabled={busy} onClick={props.onClose}>{cancel}</Button>
      <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={() => void run()}>{confirm}</Button>
    </>}>
    {error && <Text role="alert" tone="danger">{error}</Text>}
  </Panel>;
}

export interface ActionSheetProps extends Pick<SheetProps, "open" | "onClose" | "title" | "description" | "style"> {
  /** Actions in reading order. */
  readonly items: readonly MenuItem[];
  /** Separate dismissal label. */
  readonly cancel?: string;
}

export function ActionSheet({ items, cancel = "Cancel", ...props }: ActionSheetProps) {
  const env = useKit();
  return <Panel {...props} action footer={<View style={paint(env, 0, actionCancel)}>
    <Pressable onClick={props.onClose} style={({ pressed }) => [paint(env, 0, actionRow, pressed && actionPressed),
      { minHeight: 56, borderTopWidth: 0 }]}>
      <Text align="center" tone="accent" style={{ fontWeight: "700" }}>{cancel}</Text>
    </Pressable>
  </View>}>
    {items.map((item, index) => {
      if (item.type === "separator") return null;
      if (item.type === "heading") return <Heading key={index} align="center" tone="secondary">{item.label}</Heading>;
      return <Pressable key={index} disabled={item.disabled} accessibilityLabel={item.label}
        style={({ pressed }) => [paint(env, 0, actionRow, pressed && actionPressed), { minHeight: 56, borderTopWidth: 0.5 }]}
        onClick={() => { item.onSelect?.(); if (!item.keepOpen) props.onClose(); }}>
        {item.icon}
        <Text align="center" tone={item.disabled ? "tertiary" : item.danger ? "danger" : "accent"}>{item.label}</Text>
      </Pressable>;
    })}
  </Panel>;
}
