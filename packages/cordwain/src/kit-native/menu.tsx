import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Animated, needsPortalRoot, ScrollView, View, useKeyboardHeight } from "#platform";
import { DEP_SIZE, nativeEnvStore } from "../native";
import type { MenuItem } from "../logic/menu";
import type { Box, Placement } from "../logic/position";
import { baseStyle } from "../style";
import { Sheet } from "./dialog";
import type { FingerEvent, HostHandle, LayoutEvent, StyleInput } from "./host";
import { CheckIcon, Ink } from "./icons";
import { colorOf, paint, useKit } from "./kit";
import { grows } from "./look";
import { menuPlace } from "./menu-place";
import { useOverlay } from "./overlay";
import { Pressable, type PressableProps } from "./pressable";
import { useSafeInsets } from "./safe-area";
import { Text } from "./text";

const panel = baseStyle({ position: "absolute", bg: "overlay", r: "lg", shadow: "dialog", border: "line-strong", py: 6 });
const touchSize = { minHeight: 44 };
const row = baseStyle({ flexDirection: "row", alignItems: "center", gap: 12, px: 16, py: 6 });
const highlight = baseStyle({ bg: "control" });
const separator = baseStyle({ bg: "line" });
const danger = baseStyle({ color: "danger" });
const shade = baseStyle({ bg: "scrim" });
const lift = baseStyle({ position: "absolute", shadow: "dialog" });
const inset = baseStyle({ p: 10 });
const watch = (notify: () => void) => nativeEnvStore.subscribeMask(DEP_SIZE, notify);
const size = () => nativeEnvStore.signatureFor(DEP_SIZE);

type Trigger = (props: PressableProps) => ReactNode;
interface AnchorProps {
  /** Render a control with the supplied ref and handlers. */
  readonly trigger: Trigger;
  /** Draw a pointer on floating hints and cards. */
  readonly arrow?: boolean;
  /** Preferred edge, alignment and gap. */
  readonly placement?: Placement;
  /** Controlled visibility. */
  readonly open?: boolean;
  /** Request a visibility change. */
  readonly onOpenChange?: (open: boolean) => void;
}

function useAnchor(props: AnchorProps, hold = false) {
  useSyncExternalStore(watch, size, size);
  const env = useKit();
  const [shown, set] = useState(false);
  const open = props.open ?? shown;
  const ref = useRef<HostHandle>(null);
  const [box, anchor] = useState<Box>();
  const measure = useCallback(() => {
    ref.current?.measureInWindow?.((left, top, width, height) => anchor({ left, top, width, height }));
  }, []);
  useLayoutEffect(() => { if (open) measure(); }, [open, measure, env.width, env.height]);
  function change(next: boolean) {
    if (props.open === undefined) set(next);
    if (next !== open) props.onOpenChange?.(next);
  }
  const show = () => change(true);
  const trigger = {
    ref, "aria-expanded": open,
    onLayout({ nativeEvent: { layout } }: LayoutEvent) {
      if (needsPortalRoot) anchor({ left: layout.x, top: layout.y, width: layout.width, height: layout.height });
      else measure();
    },
    ...(hold ? { onLongPress: show, delayLongPress: 350, accessibilityActions: [{ name: "activate", label: "Show details" }],
      onAccessibilityAction: show } : { onClick: () => change(!open) }),
  };
  return { env, open, box, ref, trigger, show, close: () => change(false), placement: props.placement, arrow: props.arrow };
}

type Anchor = ReturnType<typeof useAnchor>;
function Floating({ anchor, children, role, label, style, target }: {
  anchor: Anchor; target?: Trigger | undefined; children: ReactNode; role: string; label?: string | undefined; style?: StyleInput;
}) {
  const { env, open, close, box, ref, placement } = anchor;
  const safe = useSafeInsets();
  const keyboard = useKeyboardHeight();
  const layer = useOverlay({ open, onClose: close, trigger: ref, duration: target ? 0.18 : 0.16, modal: role !== "tooltip" });
  const [height, resize] = useState(0);
  useLayoutEffect(() => { if (!layer.mounted) resize(0); }, [layer.mounted]);
  const view = { left: safe.left, top: safe.top, width: env.width - safe.left - safe.right,
    height: env.height - safe.top - Math.max(safe.bottom, keyboard) };
  const tip = role === "menu" || anchor.arrow === false ? 0 : role === "tooltip" ? 5 : 7;
  const rect = menuPlace(box ?? view, { width: role === "tooltip" ? 220 : role === "menu" && env.fontScale > 1.4 ? 360 : 280, height }, view, target && box ? { side: box.top - view.top > view.top + view.height - box.top - box.height ? "top" : "bottom" } : { ...placement, gap: (placement?.gap ?? 6) + tip }, env.rtl);
  const { top, left, width, maxHeight, transformOrigin } = rect;
  const ready = !!box && height > 0;
  const value = layer.progress.animated;
  const zoom = !env.reducedMotion && "interpolate" in value && typeof value.interpolate === "function"
    ? { transformOrigin, transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] } : null;
  const Surface = needsPortalRoot ? View : Animated.View;
  const scale = !env.reducedMotion && "interpolate" in value && typeof value.interpolate === "function"
    ? { transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }] } : null;
  return layer.draw(<>
    {target && box && <Surface pointerEvents="none" aria-hidden style={[paint(env, 0, lift), box, scale]}>
      {target({})}
    </Surface>}
    <Surface role={role} accessibilityLabel={label} aria-hidden={!ready} pointerEvents={ready ? "auto" : "none"}
    onLayout={e => resize(e.nativeEvent.layout.height)}
    style={[paint(env, 0, panel), style, { top, left, width, maxHeight, opacity: ready ? 1 : 0 }, zoom]}>
    {!!tip && box && ready && <Pointer size={tip} anchor={box} rect={rect} height={height} />}
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>{children}</ScrollView>
  </Surface></>, target ? paint(env, 0, shade) : undefined);
}

function Pointer({ size, anchor, rect, height }: {
  size: number; anchor: Box; rect: ReturnType<typeof menuPlace>; height: number;
}) {
  const face = paint(useKit(), 0, panel);
  const vertical = rect.side === "top" || rect.side === "bottom";
  const length = vertical ? rect.width : height;
  const radius = Number(face.borderRadius ?? 0);
  if (length < 2 * (radius + size)) return null;
  const center = vertical ? anchor.left + anchor.width / 2 - rect.left : anchor.top + anchor.height / 2 - rect.top;
  const start = Math.max(radius, Math.min(center - size, length - radius - 2 * size));
  const edge = { top: "bottom", bottom: "top", left: "right", right: "left" }[rect.side];
  const side = size * Math.SQRT2;
  const offset = size - side / 2;
  return <View pointerEvents="none" style={{ position: "absolute", overflow: "hidden", [edge]: -size,
    ...(vertical ? { width: size * 2, height: size, left: start } : { height: size * 2, width: size, top: start }) }}>
    <View style={[face, { width: side, height: side, paddingTop: 0, paddingBottom: 0, borderRadius: 0,
      [vertical ? "left" : "top"]: offset, [edge]: offset, transform: [{ rotate: "45deg" }] }]} />
  </View>;
}

export interface MenuProps extends Omit<AnchorProps, "arrow"> {
  /** Commands, headings and separators. */
  readonly items: readonly MenuItem[];
}

export interface ContextMenuProps extends Pick<MenuProps, "items"> {
  /** Name read with the menu. */
  readonly label: string;
  /** Render the long press target. */
  readonly children: Trigger;
  /** Content above the commands. */
  readonly preview?: ReactNode;
}

export function Menu(props: MenuProps) {
  return <Commands {...props} />;
}
export function ContextMenu({ children, ...props }: ContextMenuProps) {
  return <Commands {...props} trigger={children} context />;
}

export function Commands(props: MenuProps & { option?: (i: number, choose: () => void) => ReactNode; context?: boolean; label?: string; preview?: ReactNode }) {
  const anchor = useAnchor(props, props.context);
  const { env, open, close } = anchor;
  const [pages, push] = useState<readonly (readonly MenuItem[])[]>([]);
  const items = pages.at(-1) ?? props.items;
  const checks = items.some(item => item.type !== "heading" && item.type !== "separator" && (item.radio || item.checked !== undefined));
  const rows = useRef(new Map<number, HostHandle>());
  const bounds = useRef(new Map<number, Box>());
  const [active, mark] = useState(-1);
  const sliding = useRef(false);
  const generation = useRef(0);
  const choose = useRef<(index: number) => void>(() => {});
  useLayoutEffect(() => {
    if (!open) { push([]); mark(-1); sliding.current = false; }
    return () => { generation.current++; };
  }, [open]);
  function select(index: number) {
    const item = items[index];
    if (!item || item.type === "separator" || item.type === "heading" || item.disabled) return;
    if (item.items) { push([...pages, item.items]); mark(-1); return; }
    item.onSelect?.();
    if (!item.keepOpen) close();
  }
  useLayoutEffect(() => { choose.current = select; });
  function measureRow(index: number) {
    const node = rows.current.get(index);
    node?.measureInWindow?.((left, top, width, height) => {
      if (rows.current.get(index) === node) bounds.current.set(index, { left, top, width, height });
    });
  }
  function locate({ nativeEvent: { pageX, pageY } }: FingerEvent, release: boolean) {
    const id = ++generation.current;
    mark(-1);
    let pending = rows.current.size;
    for (const [index, node] of rows.current) {
      const hit = (x: number, y: number, w: number, h: number) => {
        if (generation.current !== id) return;
        pending--;
        if (pageX < x || pageY < y || pageX >= x + w || pageY >= y + h) {
          if (!pending && release && props.context) close();
          return;
        }
        generation.current++;
        if (release) choose.current(index);
        else mark(index);
      };
      const box = bounds.current.get(index);
      if (box && !release) hit(box.left, box.top, box.width, box.height);
      else node.measureInWindow?.(hit);
    }
  }
  const latest = useRef(locate);
  useLayoutEffect(() => { latest.current = locate; });
  const handlers = {
    ...anchor.trigger, onLongPress: anchor.show,
    onTouchMove(e: FingerEvent) { if (rows.current.size) { sliding.current = true; latest.current(e, false); } },
    onTouchEnd(e: FingerEvent) { if (sliding.current || props.context && rows.current.size) latest.current(e, true); sliding.current = false; },
    onTouchCancel() { sliding.current = false; generation.current++; mark(-1); },
  };
  return <>
    {props.trigger(handlers)}
    <Floating anchor={anchor} role="menu" label={props.label} target={props.context ? props.trigger : undefined}>
      {props.preview}
      {pages.length > 0 && <Pressable style={[paint(env, 0, row), touchSize]} onClick={() => push(pages.slice(0, -1))}><Text>Back</Text></Pressable>}
      {items.map((item, index) => {
        if (props.option) return props.option(index, () => select(index));
        if (item.type === "separator") return <View key={index} style={[paint(env, 0, separator), { height: 0.5 }]} />;
        if (item.type === "heading") return <Text key={index} text="caption" style={paint(env, 0, inset)}>{item.label}</Text>;
        return <Pressable key={index} role={item.radio ? "menuitemradio" : item.checked !== undefined ? "menuitemcheckbox" : "menuitem"}
          onLayout={() => measureRow(index)}
          ref={node => { if (node) rows.current.set(index, node); else rows.current.delete(index); }}
          accessibilityLabel={item.label} accessibilityState={{ disabled: !!item.disabled, checked: item.checked }}
          disabled={item.disabled} onClick={() => select(index)}
          style={({ pressed }) => [paint(env, 0, row, (pressed || index === active) && highlight), touchSize]}>
          {checks && <View style={{ width: 24 }}>{item.checked && <CheckIcon />}</View>}
          <View style={paint(env, 0, grows)}>
            <Text tone={item.disabled ? "tertiary" : item.danger ? "danger" : "ink"}>{item.label}</Text>
            {item.hint && <Text text="caption" tone="secondary">{item.hint}</Text>}
          </View>
          {item.icon != null && <Ink.Provider value={item.danger ? colorOf(env, danger) : undefined}>{item.icon}</Ink.Provider>}
          {item.items && <Text>{env.rtl ? "‹" : "›"}</Text>}
        </Pressable>;
      })}
    </Floating>
  </>;
}

export interface PopoverProps extends AnchorProps {
  /** Accessible panel name. */
  readonly label: string;
  /** Body or a function receiving the dismissal callback. */
  readonly children: ReactNode | ((close: () => void) => ReactNode);
  /** Choose a sheet or floating surface on small screens. */
  readonly narrow?: "sheet" | "window";
  /** Native surface overrides. */
  readonly style?: StyleInput;
}
export interface HoverCardProps extends Pick<PopoverProps, "trigger" | "placement" | "style" | "arrow"> {
  /** Content shown after a hold or hover. */
  readonly children: ReactNode;
  /** Pointer delay in milliseconds. */
  readonly delay?: number;
}
export interface TooltipProps extends Pick<AnchorProps, "placement" | "arrow"> {
  /** Hint shown while held. */
  readonly text: ReactNode;
  /** Shortcut read with the hint. */
  readonly shortcut?: string;
  /** Use the hint as the control name. */
  readonly isLabel?: boolean;
  /** Render the target. */
  readonly children: Trigger;
}

function useDelay() {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useLayoutEffect(() => cancel, []);
  return (run?: () => void, delay = 0) => {
    cancel();
    if (run) timer.current = setTimeout(run, delay);
  };
}
export function Tooltip({ children, text, shortcut, isLabel, ...props }: TooltipProps) {
  const anchor = useAnchor({ ...props, trigger: children, placement: props.placement ?? { side: "top" } }, true);
  const later = useDelay();
  const hint = typeof text === "string" ? [text, shortcut].filter(Boolean).join(", ") : undefined;
  return <>
    {children({ ...anchor.trigger, [isLabel ? "accessibilityLabel" : "accessibilityHint"]: hint,
      onPressIn: () => later(), onPressOut: () => later(anchor.close, 1500) })}
    <Floating anchor={anchor} role="tooltip"><Text style={paint(anchor.env, 0, inset)}>{text}</Text></Floating>
  </>;
}
export function HoverCard(props: HoverCardProps) {
  return <Card {...props} label="Details" hover delay={props.delay ?? 450} />;
}
export function Popover(props: PopoverProps) {
  return <Card {...props} />;
}
function Card(props: PopoverProps & { hover?: boolean; delay?: number }) {
  const anchor = useAnchor(props, props.hover);
  const later = useDelay();
  const body = typeof props.children === "function" ? props.children(anchor.close) : props.children;
  const content = typeof body === "string" ? <Text>{body}</Text> : body;
  return <>
    {props.trigger({ ...anchor.trigger, ...(props.hover && {
      onHoverIn: () => later(anchor.show, props.delay), onHoverOut: () => later(anchor.close, 180),
    }) })}
    {anchor.env.width < 640 && props.narrow !== "window"
      ? <Sheet title={props.label} open={anchor.open} onClose={anchor.close} style={props.style}>{content}</Sheet>
      : <Floating anchor={anchor} role="dialog" label={props.label} style={props.style}>
          <View style={paint(anchor.env, 0, inset)}>{content}</View>
        </Floating>}
  </>;
}
